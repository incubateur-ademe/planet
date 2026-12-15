import { Result } from 'neverthrow'
import { readWasteTreatment } from '../application/data/dechets/read-waste-treatment.ts'
import { toWasteAssumptions } from '../application/data/dechets/to-waste-assumptions.ts'
import { computedStatusOf } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import { combineWasteLevers } from './combine-waste-levers.ts'
import { toInventoryAssumptions } from './inventory-at-date.ts'
import { toWasteInventoryScope } from './inventory-scope-limits.ts'
import { resolveInventoryAtDate } from './resolve-inventory-at-date.ts'
import type { ScenarioOutcome } from './combination.ts'
import type { ScenarioDechetsRequest } from './scenario-dechets-request.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.6 et 8.3 : le hors périmètre des déchets est constant, et seule l'évolution de la population des sites de traitement est modélisée
const POPULATION_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population des sites de traitement',
  effect:
    'Le résultat projeté suit la seule évolution de la population : les facteurs d’émission des sites, les déchets hors ménagers, les eaux usées et la captation du méthane ne sont pas projetés ; la documentation (8.3) considère ce hors périmètre constant',
}

// Source : choix de conception, non validé : limite du levier de sobriété (« Scénario global Déchets ») que la combinaison lève, puisqu'elle calcule le cumul que chaque levier seul ne calcule pas
const LIMITS_LIFTED_BY_COMBINATION: readonly string[] = ['Deux leviers cumulés']

// Source : choix de conception, non validé : les leviers du scénario Déchets, dont le niveau du territoire doit être calculé pour que le scénario le soit
const SCENARIO_DECHETS_LEVERS: readonly LeverId[] = ['dechets_mode_de_traitement', 'dechets_sobriete']

function toPopulationAssumption(
  projection: ScenarioDechetsRequest['parameters']['projection'],
): AppliedAssumptions {
  if (projection === undefined) return {}
  return {
    populationEvolution: {
      value: projection.evolutionPopulation.toFixed(),
      source:
        'Valeur saisie : documentation fonctionnelle PlanET (juin 2026), 8.2.6, propose par défaut l’hypothèse de l’Insee d’évolution de la population départementale, absente du paquet',
      limit:
        'La population couverte par les sites de traitement n’est pas celle du territoire : une collectivité qui dépend de sites situés ailleurs saisit l’évolution de la population concernée',
    },
  }
}

function combineScenarioDechets({
  request,
  context,
}: {
  request: ScenarioDechetsRequest
  context: EstimationContext
}): Result<ScenarioOutcome, EstimationError> {
  const { territory, parameters } = request
  return Result.combine(
    SCENARIO_DECHETS_LEVERS.map((lever) => computedStatusOf({ lever, level: territory.level })),
  ).andThen((statuses) =>
    context
      .getCommunesOf(territory)
      .andThen((communes) =>
        Result.combine([
          readWasteTreatment({ dataSource: context.dataSource, communes }),
          resolveInventoryAtDate({
            dataSource: context.dataSource,
            territory,
            inventaireADate: parameters.inventaireADate,
            sector: 'dechets',
          }),
        ]),
      )
      .map(([wasteTypes, inventory]) => {
        const combination = combineWasteLevers({ wasteTypes, parameters, inventory })
        return {
          combination,
          statuses,
          appliedAssumptions: {
            ...toWasteAssumptions(wasteTypes),
            ...toPopulationAssumption(parameters.projection),
            ...toInventoryAssumptions(inventory, toWasteInventoryScope()),
          },
          scopeLimit:
            combination.projection === undefined ? WITHOUT_PROJECTION_LIMIT : POPULATION_PROJECTION_LIMIT,
          liftedLimits: LIMITS_LIFTED_BY_COMBINATION,
          sharedLimits: [],
        }
      }),
  )
}

export { combineScenarioDechets }
