import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { DatasetProvenance } from '../domain/data-source.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'
import type { ComputedStatus, LeverId } from '../domain/lever-registry.ts'

type CombinationStep = {
  readonly lever: LeverId
  readonly reduction: string
  readonly cumulativeReduction: string
}

type PopulationProjection = {
  readonly horizonYear?: string
  readonly populationFactor: string
  readonly surfaceFactor?: string
  readonly projectedEmissions: string
  readonly netReduction: string
}

type LeverCombination = {
  readonly baselineEmissions?: string
  readonly reduction: string
  readonly steps: readonly CombinationStep[]
  readonly projection?: PopulationProjection
}

type ScenarioOutcome = {
  readonly combination: LeverCombination
  readonly statuses: readonly ComputedStatus[]
  readonly appliedAssumptions: AppliedAssumptions
  readonly scopeLimit: LeverLimit
  readonly liftedLimits: readonly string[]
  readonly sharedLimits: readonly LeverLimit[]
}

type CombinationEstimate = {
  readonly reduction: string
  readonly baselineEmissions?: string
  readonly steps: readonly CombinationStep[]
  readonly projection?: PopulationProjection
  readonly appliedAssumptions: AppliedAssumptions
  readonly status: ComputedStatus
  readonly limits: readonly LeverLimit[]
  readonly datasets: readonly DatasetProvenance[]
}

export type {
  CombinationEstimate,
  CombinationStep,
  LeverCombination,
  PopulationProjection,
  ScenarioOutcome,
}
