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
  readonly projectedOutOfScopeEmissions?: string
  readonly projectedTotalEmissions?: string
  readonly netReduction: string
}

type StructuralEvolutionEmissions = {
  readonly hedgeRemoval: string
  readonly artificialisation: string
  readonly artificialisationAvoided: string
  readonly wetlandDestruction: string
  readonly wetlandDestructionAvoided: string
  readonly grasslandConversion: string
  readonly grasslandPreservation: string
  readonly forestSinkDecline: string
}

type StructuralEvolution = {
  readonly referenceYear: string
  readonly horizonYear: string
  readonly emissions: StructuralEvolutionEmissions
  readonly netEmissions: string
  readonly netBalance: string
}

type AgricultureEvolution = {
  readonly horizonYear: string
  readonly remainingEntericEmissions?: string
  readonly geneticSelectionReduction?: string
  readonly electricityDecarbonationReduction?: string
  readonly gasDecarbonationReduction?: string
  readonly heatDecarbonationReduction?: string
  readonly totalReduction: string
}

type LeverCombination = {
  readonly baselineEmissions?: string
  readonly reduction: string
  readonly steps: readonly CombinationStep[]
  readonly projection?: PopulationProjection
  readonly structuralEvolution?: StructuralEvolution
  readonly agricultureEvolution?: AgricultureEvolution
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
  readonly structuralEvolution?: StructuralEvolution
  readonly agricultureEvolution?: AgricultureEvolution
  readonly appliedAssumptions: AppliedAssumptions
  readonly status: ComputedStatus
  readonly limits: readonly LeverLimit[]
  readonly datasets: readonly DatasetProvenance[]
}

export type {
  AgricultureEvolution,
  CombinationEstimate,
  CombinationStep,
  LeverCombination,
  PopulationProjection,
  ScenarioOutcome,
  StructuralEvolution,
  StructuralEvolutionEmissions,
}
