import { Result, ok } from 'neverthrow'
import { getResidentialInputs } from '../application/residential-consumption/get-residential-inputs.ts'
import { readHousingSurfaces } from '../application/residential-consumption/read-housing-surfaces.ts'
import { computedStatusOf } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import type { DataSourceError } from '../domain/data-source.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import { createResidentialState } from '../domain/residential-energy.ts'
import { toChangementSystemeAssumptions } from '../levers/residentiel-changement-systeme-chauffage/index.ts'
import { toRenovationAssumptions } from '../levers/residentiel-renovation/index.ts'
import { combineResidentialLevers } from './combine-residential-levers.ts'
import type { ScenarioOutcome } from './combination.ts'
import type { ScenarioResidentielRequest } from './scenario-residentiel-request.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

// Source : choix de conception, non validé : les leviers du scénario Résidentiel, dont le niveau du territoire doit être calculé pour que le scénario le soit
const SCENARIO_RESIDENTIEL_LEVERS: readonly LeverId[] = [
  'residentiel_renovation',
  'residentiel_changement_systeme_chauffage',
  'residentiel_sobriete',
]

// Source : choix de conception, non validé : la rénovation et le changement de système annoncent la même hypothèse nationalHeatingShares avec des textes différents ; celle de la rénovation prend ce nom quand les deux leviers sont demandés
const RENOVATION_NATIONAL_HEATING_SHARES = 'renovationNationalHeatingShares'

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.2 et feuille `SG Résidentiel` : les consommations suivent l'évolution de la surface habitée, de la population et des m² par habitant, des facteurs d'émission (mix électrique, mix gazier, réseaux de chaleur) et de l'effet rebond
const POPULATION_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population et aux m² par habitant',
  effect:
    'Le résultat projeté suit la surface habitée, produit de l’évolution de la population et de celle des m² par habitant, toutes les consommations variant comme elle ; le mix électrique, le mix gazier, la décarbonation des réseaux de chaleur, l’effet rebond et le hors périmètre ne sont pas projetés',
}

function toProjectionAssumptions(
  projection: ScenarioResidentielRequest['parameters']['projection'],
): AppliedAssumptions {
  if (projection === undefined) return {}
  const surfaceAssumption =
    projection.evolutionSurfaceParHabitant === undefined
      ? {}
      : {
          surfacePerInhabitantEvolution: {
            value: projection.evolutionSurfaceParHabitant.toFixed(),
            source:
              'Valeur saisie : documentation fonctionnelle PlanET (juin 2026), 8.2.2 et feuille SG Résidentiel (« Evolution de la surface habitée, croisement des hypothèses d’évolutions de population et de m² par habitant »)',
            limit:
              'Toutes les consommations varient comme la surface habitée : la part du chauffage, de l’eau chaude et des usages spécifiques qui ne dépend pas de la surface n’est pas distinguée',
          },
        }
  return {
    populationEvolution: {
      value: projection.evolutionPopulation.toFixed(),
      source:
        'Valeur saisie : documentation fonctionnelle PlanET (juin 2026), 8.1.3 et 8.2.2, propose par défaut l’évolution de la population selon l’Insee, absente du paquet',
      limit:
        'La consommation d’un territoire ne suit pas exactement sa population : la surface habitée dépend aussi de la construction et de la démolition de logements',
    },
    ...surfaceAssumption,
  }
}

function toResidentielAssumptions(parameters: ScenarioResidentielRequest['parameters']): AppliedAssumptions {
  const { renovation, changementSystemeChauffage } = parameters
  const changementAssumptions =
    changementSystemeChauffage === undefined
      ? {}
      : toChangementSystemeAssumptions({
          hasUnspecifiedShare: [
            changementSystemeChauffage.fractionCibleElectricite,
            changementSystemeChauffage.fractionCibleGazNaturel,
            changementSystemeChauffage.fractionCibleFioul,
            changementSystemeChauffage.fractionCibleBois,
            changementSystemeChauffage.fractionCibleReseauChaleur,
          ].some((share) => share === undefined),
        })
  const projectionAssumptions = toProjectionAssumptions(parameters.projection)
  if (renovation === undefined) return { ...changementAssumptions, ...projectionAssumptions }
  const renovationAssumptions = Object.fromEntries(
    Object.entries(toRenovationAssumptions()).map(([name, assumption]) => [
      name === 'nationalHeatingShares' && changementSystemeChauffage !== undefined
        ? RENOVATION_NATIONAL_HEATING_SHARES
        : name,
      assumption,
    ]),
  )
  return { ...renovationAssumptions, ...changementAssumptions, ...projectionAssumptions }
}

function combineScenarioResidentiel({
  request,
  context,
}: {
  request: ScenarioResidentielRequest
  context: EstimationContext
}): Result<ScenarioOutcome, EstimationError> {
  const { territory, parameters } = request
  const { dataSource, getCommunesOf, getDepartementByCommune } = context
  return Result.combine(
    SCENARIO_RESIDENTIEL_LEVERS.map((lever) => computedStatusOf({ lever, level: territory.level })),
  ).andThen((statuses) =>
    getCommunesOf(territory)
      .andThen((communes) =>
        getResidentialInputs({ dataSource, territory, communes }).andThen((inputs) =>
          parameters.renovation === undefined
            ? ok<{ inputs: typeof inputs; housingSurfaces: undefined }, DataSourceError>({ inputs, housingSurfaces: undefined })
            : readHousingSurfaces({ dataSource, territory, communes, getDepartementByCommune }).map(
                (housingSurfaces) => ({ inputs, housingSurfaces }),
              ),
        ),
      )
      .andThen(({ inputs, housingSurfaces }) =>
        combineResidentialLevers({
          state: createResidentialState(inputs),
          parameters,
          housingSurfaces,
        }),
      )
      .map((combination) => ({
        combination,
        statuses,
        appliedAssumptions: toResidentielAssumptions(parameters),
        scopeLimit: combination.projection === undefined ? WITHOUT_PROJECTION_LIMIT : POPULATION_PROJECTION_LIMIT,
        liftedLimits: [],
        sharedLimits: [],
      })),
  )
}

export { combineScenarioResidentiel }
