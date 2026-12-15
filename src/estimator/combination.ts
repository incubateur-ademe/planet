import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { DatasetProvenance } from '../domain/data-source.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'
import type { ComputedStatus, LeverId } from '../domain/lever-registry.ts'

type CombinationStep = {
  readonly lever: LeverId
  readonly reduction: string
  readonly cumulativeReduction: string
}

type ProjectionEvolution =
  | 'habited_surface'
  | 'population'
  | 'population_employment'
  | 'vehicle_consumption'
  | 'electricity_mix'
  | 'electricity_gas_mix'
  | 'heat_networks'
  | 'biofuels'
  | 'genetic_selection'
  | 'rebound_effect'
  | 'hedge_removal'
  | 'forest_sink_decline'
  | 'artificialisation'
  | 'artificialisation_limitation'
  | 'grassland_conversion'
  | 'grassland_preservation'
  | 'wetland_destruction'

// Source : choix de conception, non validé : les évolutions de projection à l'exécution, pour le schéma de la réponse du combineur ; un test vérifie que la liste couvre ProjectionEvolution
const PROJECTION_EVOLUTIONS = [
  'habited_surface',
  'population',
  'population_employment',
  'vehicle_consumption',
  'electricity_mix',
  'electricity_gas_mix',
  'heat_networks',
  'biofuels',
  'genetic_selection',
  'rebound_effect',
  'hedge_removal',
  'forest_sink_decline',
  'artificialisation',
  'artificialisation_limitation',
  'grassland_conversion',
  'grassland_preservation',
  'wetland_destruction',
] as const satisfies readonly ProjectionEvolution[]

type ProjectionStep = {
  readonly evolution: ProjectionEvolution
  readonly reduction: string
  readonly cumulativeReduction: string
}

type PopulationProjection = {
  readonly horizonYear?: string
  readonly populationFactor: string
  readonly habitedSurfaceFactor?: string
  readonly projectedEmissions: string
  readonly projectedOutOfScopeEmissions?: string
  readonly projectedTotalEmissions?: string
  readonly netReduction: string
  readonly steps?: readonly ProjectionStep[]
}

type StructuralEvolutionEmissions = {
  readonly hedgeRemoval: string
  readonly artificialisation: string
  readonly artificialisationAvoided: string
  readonly wetlandDestruction: string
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
  readonly steps: readonly ProjectionStep[]
}

type AgricultureEvolution = {
  readonly horizonYear: string
  readonly remainingEntericEmissions?: string
  readonly geneticSelectionReduction?: string
  readonly electricityDecarbonationReduction?: string
  readonly gasDecarbonationReduction?: string
  readonly heatDecarbonationReduction?: string
  readonly steps: readonly ProjectionStep[]
  readonly totalReduction: string
}

type InventoryAtDate = {
  readonly source: 'saisie' | 'citepa' | 'observatoires'
  readonly year?: string
  readonly fallback?: true
  readonly emissions: string
  readonly notInInventoryEmissions?: string
  readonly outOfScopeEmissions?: string
  readonly emissionsAfterLevers?: string
}

type LeverCombination = {
  readonly leverScopeEmissions?: string
  readonly inventoryAtDate?: InventoryAtDate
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
  readonly leverScopeEmissions?: string
  readonly inventoryAtDate?: InventoryAtDate
  readonly steps: readonly CombinationStep[]
  readonly projection?: PopulationProjection
  readonly structuralEvolution?: StructuralEvolution
  readonly agricultureEvolution?: AgricultureEvolution
  readonly appliedAssumptions: AppliedAssumptions
  readonly status: ComputedStatus
  readonly limits: readonly LeverLimit[]
  readonly datasets: readonly DatasetProvenance[]
}

export { PROJECTION_EVOLUTIONS }
export type {
  AgricultureEvolution,
  CombinationEstimate,
  CombinationStep,
  InventoryAtDate,
  LeverCombination,
  PopulationProjection,
  ProjectionEvolution,
  ProjectionStep,
  ScenarioOutcome,
  StructuralEvolution,
  StructuralEvolutionEmissions,
}
