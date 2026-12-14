import type { Result } from 'neverthrow'
import { uniqBy } from 'es-toolkit'
import { match } from 'ts-pattern'
import { z } from 'zod'
import { createEstimationContext } from '../application/estimate/create-estimation-context.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { ensureTerritoryInScope } from '../application/estimate/ensure-territory-in-scope.ts'
import { recordDatasetReads } from '../application/estimate/record-dataset-reads.ts'
import type { DataSource, DatasetProvenance } from '../domain/data-source.ts'
import { LEVER_LIMITS, type LeverLimit } from '../domain/lever-limits.ts'
import { weakestStatus } from '../domain/lever-registry.ts'
import { combineScenarioAgriculture } from './combine-scenario-agriculture.ts'
import { combineScenarioDechets } from './combine-scenario-dechets.ts'
import { combineScenarioMarchandises } from './combine-scenario-marchandises.ts'
import { combineScenarioUtcatf } from './combine-scenario-utcatf.ts'
import { combineScenarioPersonnes } from './combine-scenario-personnes.ts'
import { combineScenarioResidentiel } from './combine-scenario-residentiel.ts'
import type {
  AgricultureEvolution,
  CombinationEstimate,
  CombinationStep,
  PopulationProjection,
  ProjectionEvolution,
  ProjectionStep,
  ScenarioOutcome,
  StructuralEvolution,
} from './combination.ts'
import { parseWithSchema } from './parse-request.ts'
import { readDatasetProvenances } from './read-dataset-provenances.ts'
import {
  scenarioAgricultureRequestSchema,
  type ScenarioAgricultureRequestInput,
} from './scenario-agriculture-request.ts'
import { scenarioDechetsRequestSchema, type ScenarioDechetsRequestInput } from './scenario-dechets-request.ts'
import {
  scenarioMarchandisesRequestSchema,
  type ScenarioMarchandisesRequestInput,
} from './scenario-marchandises-request.ts'
import { scenarioPersonnesRequestSchema, type ScenarioPersonnesRequestInput } from './scenario-personnes-request.ts'
import {
  scenarioResidentielRequestSchema,
  type ScenarioResidentielRequestInput,
} from './scenario-residentiel-request.ts'
import { scenarioUtcatfRequestSchema, type ScenarioUtcatfRequestInput } from './scenario-utcatf-request.ts'

type CombinationRequestInput =
  | ScenarioAgricultureRequestInput
  | ScenarioDechetsRequestInput
  | ScenarioMarchandisesRequestInput
  | ScenarioPersonnesRequestInput
  | ScenarioResidentielRequestInput
  | ScenarioUtcatfRequestInput

type Combiner = (request: unknown) => Result<CombinationEstimate, EstimationError>

const combinationRequestSchema = z.discriminatedUnion('id', [
  scenarioDechetsRequestSchema,
  scenarioMarchandisesRequestSchema,
  scenarioPersonnesRequestSchema,
  scenarioAgricultureRequestSchema,
  scenarioUtcatfRequestSchema,
  scenarioResidentielRequestSchema,
])

function limitsOf({
  combination,
  liftedLimits,
  scopeLimit,
  sharedLimits,
}: ScenarioOutcome): readonly LeverLimit[] {
  const leverLimits = combination.steps
    .flatMap(({ lever }) => LEVER_LIMITS[lever])
    .filter(({ limit }) => !liftedLimits.includes(limit))
  return uniqBy([...sharedLimits, ...leverLimits, scopeLimit], ({ limit }) => limit)
}

function freezeCombinationEstimate(estimate: CombinationEstimate): CombinationEstimate {
  return Object.freeze({
    ...estimate,
    steps: Object.freeze(estimate.steps.map((step) => Object.freeze({ ...step }))),
    limits: Object.freeze(estimate.limits.map((limit) => Object.freeze({ ...limit }))),
    datasets: Object.freeze(estimate.datasets.map((dataset) => Object.freeze({ ...dataset }))),
    ...(estimate.projection === undefined ? {} : { projection: Object.freeze({ ...estimate.projection }) }),
    ...(estimate.inventoryAtDate === undefined ? {} : { inventoryAtDate: Object.freeze({ ...estimate.inventoryAtDate }) }),
    ...(estimate.structuralEvolution === undefined
      ? {}
      : {
          structuralEvolution: Object.freeze({
            ...estimate.structuralEvolution,
            emissions: Object.freeze({ ...estimate.structuralEvolution.emissions }),
          }),
        }),
    ...(estimate.agricultureEvolution === undefined
      ? {}
      : { agricultureEvolution: Object.freeze({ ...estimate.agricultureEvolution }) }),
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

function toCombinationEstimate({
  outcome,
  datasets,
}: {
  outcome: ScenarioOutcome
  datasets: readonly DatasetProvenance[]
}): CombinationEstimate {
  return freezeCombinationEstimate({
    ...outcome.combination,
    appliedAssumptions: outcome.appliedAssumptions,
    status: weakestStatus(outcome.statuses),
    limits: limitsOf(outcome),
    datasets,
  })
}

function createCombiner(dataSource: DataSource): Combiner {
  const recorder = recordDatasetReads(dataSource)
  const context: EstimationContext = createEstimationContext(recorder.dataSource)
  const scopeContext: EstimationContext = createEstimationContext(dataSource)

  return (request) =>
    parseWithSchema(combinationRequestSchema, request)
      .andThen((parsed) => {
        recorder.takeReadDatasets()
        return ensureTerritoryInScope({ territory: parsed.territory, context: scopeContext }).andThen(() =>
          match(parsed)
          .with({ id: 'scenario_dechets' }, (scenario) => combineScenarioDechets({ request: scenario, context }))
          .with({ id: 'scenario_marchandises' }, (scenario) =>
            combineScenarioMarchandises({ request: scenario, context }),
          )
          .with({ id: 'scenario_personnes' }, (scenario) =>
            combineScenarioPersonnes({ request: scenario, context }),
          )
          .with({ id: 'scenario_agriculture' }, (scenario) =>
            combineScenarioAgriculture({ request: scenario, context }),
          )
          .with({ id: 'scenario_utcatf' }, (scenario) => combineScenarioUtcatf({ request: scenario, context }))
          .with({ id: 'scenario_residentiel' }, (scenario) =>
            combineScenarioResidentiel({ request: scenario, context }),
          )
          .exhaustive(),
        )
      })
      .andThen((outcome) =>
        readDatasetProvenances({ recorder, dataSource }).map((datasets) =>
          toCombinationEstimate({ outcome, datasets }),
        ),
      )
}

export { combinationRequestSchema, createCombiner }
export type {
  AgricultureEvolution,
  CombinationEstimate,
  CombinationRequestInput,
  CombinationStep,
  Combiner,
  PopulationProjection,
  ProjectionEvolution,
  ProjectionStep,
  StructuralEvolution,
}
