import { Result } from 'neverthrow'
import { uniqBy } from 'es-toolkit'
import { z } from 'zod'
import { computedStatusOf } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import { createEstimationContext } from '../application/estimate/create-estimation-context.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { recordDatasetReads } from '../application/estimate/record-dataset-reads.ts'
import { readWasteTreatment } from '../application/data/dechets/read-waste-treatment.ts'
import { toWasteAssumptions } from '../application/data/dechets/to-waste-assumptions.ts'
import type { DataSource, DatasetProvenance } from '../domain/data-source.ts'
import { LEVER_LIMITS, type LeverLimit } from '../domain/lever-limits.ts'
import { weakestStatus, type ComputedStatus, type LeverId } from '../domain/lever-registry.ts'
import {
  combineWasteLevers,
  type CombinationStep,
  type PopulationProjection,
} from './combine-waste-levers.ts'
import { parseWithSchema } from './parse-request.ts'
import { readDatasetProvenances } from './read-dataset-provenances.ts'
import { scenarioDechetsRequestSchema, type ScenarioDechetsRequest } from './scenario-dechets-request.ts'

type CombinationEstimate = {
  readonly reduction: string
  readonly baselineEmissions: string
  readonly steps: readonly CombinationStep[]
  readonly projection?: PopulationProjection
  readonly appliedAssumptions: AppliedAssumptions
  readonly status: ComputedStatus
  readonly limits: readonly LeverLimit[]
  readonly datasets: readonly DatasetProvenance[]
}

type Combiner = (request: unknown) => Result<CombinationEstimate, EstimationError>

// Source : documentation fonctionnelle PlanET (juin 2026), 10.6 : « estimation sur la base des données de territoires à date, sans projection dans le temps et impact des autres paramètres »
const WITHOUT_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Estimation sur la base des données du territoire à date, sans projection dans le temps',
  effect:
    'Le résultat ne tient compte ni de l’évolution de la population ni des hypothèses nationales : ce n’est pas une estimation à l’horizon d’un plan d’actions',
}

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.6 et 8.3 : le hors périmètre des déchets est constant, et seule l'évolution de la population des sites de traitement est modélisée
const POPULATION_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population des sites de traitement',
  effect:
    'Le résultat projeté suit la seule évolution de la population : les facteurs d’émission des sites, les déchets hors ménagers, les eaux usées et la captation du méthane ne sont pas projetés',
}

// Source : choix de conception, non validé : limite du levier de sobriété (« Scénario global Déchets ») que la combinaison lève, puisqu'elle calcule le cumul que chaque levier seul ne calcule pas
const LIMITS_LIFTED_BY_COMBINATION: readonly string[] = ['Deux leviers cumulés']

// Source : choix de conception, non validé : les leviers du scénario Déchets, dont le niveau du territoire doit être calculé pour que le scénario le soit
const SCENARIO_DECHETS_LEVERS: readonly LeverId[] = ['dechets_mode_de_traitement', 'dechets_sobriete']

const combinationRequestSchema = z.discriminatedUnion('id', [scenarioDechetsRequestSchema])

function limitsOf({
  steps,
  isProjected,
}: {
  steps: readonly CombinationStep[]
  isProjected: boolean
}): readonly LeverLimit[] {
  const leverLimits = steps
    .flatMap(({ lever }) => LEVER_LIMITS[lever])
    .filter(({ limit }) => !LIMITS_LIFTED_BY_COMBINATION.includes(limit))
  const scopeLimit = isProjected ? POPULATION_PROJECTION_LIMIT : WITHOUT_PROJECTION_LIMIT
  return uniqBy([...leverLimits, scopeLimit], ({ limit }) => limit)
}

function toPopulationAssumption(
  projection: ScenarioDechetsRequest['parameters']['projection'],
): AppliedAssumptions {
  if (projection === undefined) return {}
  return {
    populationEvolution: {
      value: projection.evolutionPopulation.toFixed(),
      source:
        'Valeur saisie : documentation fonctionnelle PlanET (juin 2026), 8.2.6, propose par défaut l’évolution de la population du département selon l’Insee, absente du paquet',
      limit:
        'La population couverte par les sites de traitement n’est pas celle du territoire : une collectivité qui dépend de sites situés ailleurs saisit l’évolution de la population concernée',
    },
  }
}

function freezeCombinationEstimate(estimate: CombinationEstimate): CombinationEstimate {
  return Object.freeze({
    ...estimate,
    steps: Object.freeze(estimate.steps.map((step) => Object.freeze({ ...step }))),
    limits: Object.freeze(estimate.limits.map((limit) => Object.freeze({ ...limit }))),
    datasets: Object.freeze(estimate.datasets.map((dataset) => Object.freeze({ ...dataset }))),
    ...(estimate.projection === undefined ? {} : { projection: Object.freeze({ ...estimate.projection }) }),
    appliedAssumptions: Object.freeze(
      Object.fromEntries(
        Object.entries(estimate.appliedAssumptions).map(([name, assumption]) => [
          name,
          Object.freeze({ ...assumption }),
        ]),
      ),
    ),
  })
}

function createCombiner(dataSource: DataSource): Combiner {
  const recorder = recordDatasetReads(dataSource)
  const context: EstimationContext = createEstimationContext(recorder.dataSource)

  function combineScenarioDechets(
    request: ScenarioDechetsRequest,
  ): Result<CombinationEstimate, EstimationError> {
    const { territory, parameters } = request
    return Result.combine(
      SCENARIO_DECHETS_LEVERS.map((lever) => computedStatusOf({ lever, level: territory.level })),
    ).andThen((statuses) =>
      context
        .getCommunesOf(territory)
        .andThen((communes) => readWasteTreatment({ dataSource: context.dataSource, communes }))
        .andThen((wasteTypes) => {
          const combination = combineWasteLevers({ wasteTypes, parameters })
          return readDatasetProvenances({ recorder, dataSource }).map((datasets) =>
            freezeCombinationEstimate({
              ...combination,
              appliedAssumptions: {
                ...toWasteAssumptions(wasteTypes),
                ...toPopulationAssumption(parameters.projection),
              },
              status: weakestStatus(statuses),
              limits: limitsOf({
                steps: combination.steps,
                isProjected: combination.projection !== undefined,
              }),
              datasets,
            }),
          )
        }),
    )
  }

  return (request) =>
    parseWithSchema(combinationRequestSchema, request).andThen((parsed) => {
      recorder.takeReadDatasets()
      return combineScenarioDechets(parsed)
    })
}

export { createCombiner }
export type { CombinationEstimate, CombinationStep, Combiner, PopulationProjection }
