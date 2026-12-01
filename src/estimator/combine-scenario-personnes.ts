import { Result } from 'neverthrow'
import { getPassengerTransportInputs } from '../application/data/transport-personnes/get-passenger-transport-inputs.ts'
import { readThermalFleet } from '../application/data/transport-personnes/read-thermal-fleet.ts'
import { toPassengerTransportAssumptions } from '../application/data/transport-personnes/to-passenger-transport-assumptions.ts'
import { computedStatusOf, ensureLevelComputed } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { LEVER_LIMITS, type LeverLimit } from '../domain/lever-limits.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import { createPassengerState, type PassengerThermalFleet } from '../domain/passenger-transport.ts'
import { toEcodrivingPotentialAssumption } from '../levers/transport-personnes-efficacite/index.ts'
import { toElectrificationAssumptions } from '../levers/transport-personnes-electrification/index.ts'
import { combinePassengerLevers } from './combine-passenger-levers.ts'
import type { ScenarioOutcome } from './combination.ts'
import type { ScenarioPersonnesRequest } from './scenario-personnes-request.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

// Source : choix de conception, non validé : les leviers du scénario Personnes, dont le niveau du territoire doit être calculé pour que le scénario le soit
const SCENARIO_PERSONNES_LEVERS: readonly LeverId[] = [
  'transport_personnes_sobriete_deplacements',
  'transport_personnes_report_modal',
  'transport_personnes_efficacite',
  'transport_personnes_electrification',
]

// Source : choix de conception, non validé : les limites communes aux quatre leviers sont celles du levier d'efficacité, que les trois autres renvoient à « celles du levier d'efficacité » ; le scénario les annonce toujours, avec leur définition complète
const SHARED_LIMIT_LABELS: readonly string[] = [
  'Hexagone et moins de 100 km',
  'Part du ferré par défaut',
  'Deux-roues motorisés',
  'Facteur des voitures',
]

// Source : choix de conception, non validé : les limites communes sont reprises du levier d'efficacité par leur libellé
const SHARED_LIMITS = LEVER_LIMITS.transport_personnes_efficacite.filter(({ limit }) =>
  SHARED_LIMIT_LABELS.includes(limit),
)

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : les kilomètres.passagers suivent l'évolution de la population, de l'emploi et des consommations, des intensités carbone (mix électrique, biocarburants) ; le hors périmètre suit la population, l'efficacité des véhicules particuliers et l'intensité carbone des vecteurs
const POPULATION_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population',
  effect:
    'Le résultat projeté suit la seule évolution de la population, appliquée aux passagers.km de la voiture et du transport collectif ; l’évolution de l’emploi, des flux domicile-travail des résidents, extérieurs et frontaliers, la baisse de consommation, les biocarburants, le mix électrique et le hors périmètre ne sont pas projetés',
}

function toPopulationAssumption(
  projection: ScenarioPersonnesRequest['parameters']['projection'],
): AppliedAssumptions {
  if (projection === undefined) return {}
  return {
    populationEvolution: {
      value: projection.evolutionPopulation.toFixed(),
      source:
        'Valeur saisie : documentation fonctionnelle PlanET (juin 2026), 8.1.3 et 8.2.3, propose par défaut l’évolution de la population selon l’Insee, absente du paquet',
      limit:
        'Les passagers.km domicile-travail suivent aussi l’emploi et la répartition entre résidents, extérieurs et frontaliers : multiplier par la seule population est une approximation',
    },
  }
}

function toPersonnesAssumptions({
  parameters,
  thermalFleet,
  sharedAssumptions,
}: {
  parameters: ScenarioPersonnesRequest['parameters']
  thermalFleet: PassengerThermalFleet
  sharedAssumptions: AppliedAssumptions
}): AppliedAssumptions {
  const { efficacite, electrification } = parameters
  const efficaciteAssumptions = efficacite === undefined ? {} : toEcodrivingPotentialAssumption()
  const electrificationAssumptions =
    electrification === undefined
      ? {}
      : toElectrificationAssumptions({
          fractions: {
            carElectrification: electrification.fractionElectrificationVoiture,
            busElectrification: electrification.fractionElectrificationBus,
          },
          thermalFleet,
        })
  return {
    ...sharedAssumptions,
    ...efficaciteAssumptions,
    ...electrificationAssumptions,
    ...toPopulationAssumption(parameters.projection),
  }
}

function combineScenarioPersonnes({
  request,
  context,
}: {
  request: ScenarioPersonnesRequest
  context: EstimationContext
}): Result<ScenarioOutcome, EstimationError> {
  const { territory, parameters } = request
  const { dataSource, getCommunesOf, getRegionByCommune } = context
  return Result.combine(
    SCENARIO_PERSONNES_LEVERS.map((lever) => computedStatusOf({ lever, level: territory.level })),
  ).andThen((statuses) =>
    ensureLevelComputed({ lever: 'transport_personnes_sobriete_deplacements', level: territory.level })
      .map((level) => ({ ...territory, level }))
      .andThen((typedTerritory) =>
        getCommunesOf(typedTerritory).andThen((communes) =>
          Result.combine([
            getPassengerTransportInputs({
              dataSource,
              territory: typedTerritory,
              communes,
              requestedRailShare: parameters.fractionFerroviaireTransportsCollectifs,
              getRegionByCommune,
            }),
            readThermalFleet({ dataSource, territory: typedTerritory }),
          ]),
        ),
      )
      .map(([inputs, thermalFleet]) => {
        const { transportInputs, railShare, railEmissionFactor } = inputs
        const state = createPassengerState({
          flows: transportInputs,
          railShare: railShare.fraction,
          railEmissionFactor: railEmissionFactor.emissionFactor,
          thermalFleet,
        })
        const combination = combinePassengerLevers({ state, parameters })
        return {
          combination,
          statuses,
          appliedAssumptions: toPersonnesAssumptions({
            parameters,
            thermalFleet,
            sharedAssumptions: toPassengerTransportAssumptions(inputs),
          }),
          scopeLimit: combination.projection === undefined ? WITHOUT_PROJECTION_LIMIT : POPULATION_PROJECTION_LIMIT,
          liftedLimits: [],
          sharedLimits: SHARED_LIMITS,
        }
      }),
  )
}

export { combineScenarioPersonnes }
