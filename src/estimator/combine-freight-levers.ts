import type BigNumber from 'bignumber.js'
import {
  calculateFreightEmissions,
  calculateFreightEmissionsReduction,
  scaleFreightEmissionFactors,
  scaleFreightTransport,
  type FreightState,
} from '../domain/freight-transport.ts'
import { applyTransportMarchandisesEfficacite } from '../levers/transport-marchandises-efficacite/index.ts'
import { applyTransportMarchandisesElectrification } from '../levers/transport-marchandises-electrification/index.ts'
import {
  applyTransportMarchandisesReportModal,
  DEFAULT_CYCLOLOGISTIC_TONNE_KILOMETRES,
} from '../levers/transport-marchandises-report-modal/index.ts'
import { applyTransportMarchandisesSobrieteLogistique } from '../levers/transport-marchandises-sobriete-logistique/index.ts'
import { toBig } from '../domain/big-number.ts'
import { chainStages, toOutput, type Stage } from './chain-stages.ts'
import type { LeverCombination, ProjectionEvolution, ProjectionStep } from './combination.ts'
import { detailProjection } from './detail-projection.ts'
import { toInventoryAtDate, type ResolvedInventory } from './inventory-at-date.ts'
import { projectPopulation } from './project-population.ts'
import type { ScenarioMarchandisesRequest } from './scenario-marchandises-request.ts'

// Source : élément neutre de la multiplication, pour le facteur « 1 + évolution » de la population
const ONE: BigNumber = toBig('1')

type FreightStage = Stage<FreightState>

type FreightParameters = ScenarioMarchandisesRequest['parameters']

function sobrieteLogistiqueStages({ sobrieteLogistique }: FreightParameters): readonly FreightStage[] {
  if (sobrieteLogistique === undefined) return []
  return [
    {
      lever: 'transport_marchandises_sobriete_logistique',
      apply: (state) =>
        applyTransportMarchandisesSobrieteLogistique({
          state,
          roadFreightReduction: sobrieteLogistique.fractionReductionTransportRoutier,
        }),
    },
  ]
}

function reportModalStages({ reportModal }: FreightParameters): readonly FreightStage[] {
  if (reportModal === undefined) return []
  return [
    {
      lever: 'transport_marchandises_report_modal',
      apply: (state) =>
        applyTransportMarchandisesReportModal({
          state,
          roadToRail: reportModal.fractionRouteVersFerroviaire,
          roadToWaterway: reportModal.fractionRouteVersFluvial,
          cyclologisticTonneKilometres:
            reportModal.tonnesKilometresCyclologistique ?? DEFAULT_CYCLOLOGISTIC_TONNE_KILOMETRES,
        }),
    },
  ]
}

function efficaciteStages({ efficacite }: FreightParameters): readonly FreightStage[] {
  if (efficacite === undefined) return []
  return [
    {
      lever: 'transport_marchandises_efficacite',
      apply: (state) =>
        applyTransportMarchandisesEfficacite({
          state,
          ecodrivingApplication: efficacite.fractionApplicationEcoconduite,
          loadFactorIncrease: efficacite.augmentationTauxChargement,
        }),
    },
  ]
}

function electrificationStages({ electrification }: FreightParameters): readonly FreightStage[] {
  if (electrification === undefined) return []
  return [
    {
      lever: 'transport_marchandises_electrification',
      apply: (state) =>
        applyTransportMarchandisesElectrification({
          state,
          requestedElectrifiedShare: electrification.fractionParcElectrifieSupplementaire,
        }),
    },
  ]
}

function toStages(parameters: FreightParameters): readonly FreightStage[] {
  return [
    ...sobrieteLogistiqueStages(parameters),
    ...reportModalStages(parameters),
    ...efficaciteStages(parameters),
    ...electrificationStages(parameters),
  ]
}

type EmissionFactorRatios = { readonly thermal: BigNumber; readonly electric: BigNumber }

type FreightProjectionStage = {
  readonly evolution: ProjectionEvolution
  readonly applied: boolean
  readonly ratios: EmissionFactorRatios
}

function detailFreightProjection({
  afterLevers,
  evolution,
  projectionStages,
}: {
  afterLevers: FreightState
  evolution: BigNumber
  projectionStages: readonly FreightProjectionStage[]
}): readonly ProjectionStep[] {
  const scaled = scaleFreightTransport({ state: afterLevers, factor: ONE.plus(evolution) })
  return detailProjection({
    start: afterLevers,
    stages: projectionStages.map(({ evolution: projectionEvolution, applied, ratios }) => ({
      evolution: projectionEvolution,
      applied,
      reached: scaleFreightEmissionFactors({ state: scaled, ratios }),
    })),
    calculateReduction: calculateFreightEmissionsReduction,
  })
}

function combineFreightLevers({
  state,
  parameters,
  emissionFactorRatios,
  projectionStages,
  outOfScopeEmissions,
  inventory,
}: {
  state: FreightState
  parameters: FreightParameters
  emissionFactorRatios: EmissionFactorRatios
  projectionStages: readonly FreightProjectionStage[]
  outOfScopeEmissions: BigNumber | undefined
  inventory: ResolvedInventory | undefined
}): LeverCombination {
  const chain = chainStages({
    initial: state,
    stages: toStages(parameters),
    calculateReduction: calculateFreightEmissionsReduction,
  })
  const totalReduction = calculateFreightEmissionsReduction({ before: state, after: chain.final })
  const leverScopeEmissions = calculateFreightEmissions(state)
  const combination: LeverCombination = {
    leverScopeEmissions: toOutput(leverScopeEmissions),
    ...toInventoryAtDate({ inventory, leverScopeEmissions }),
    reduction: toOutput(totalReduction),
    steps: chain.steps,
  }
  const { projection } = parameters
  if (projection === undefined) return combination
  return {
    ...combination,
    projection: {
      horizonYear: projection.anneeHorizon.toFixed(),
      ...projectPopulation({
        initial: state,
        final: chain.final,
        evolution: projection.evolutionPopulation,
        ...(outOfScopeEmissions === undefined ? {} : { outOfScopeEmissions }),
        scale: ({ state: toScale, factor }) =>
          scaleFreightEmissionFactors({
            state: scaleFreightTransport({ state: toScale, factor }),
            ratios: emissionFactorRatios,
          }),
        calculateEmissions: calculateFreightEmissions,
        calculateReduction: calculateFreightEmissionsReduction,
      }),
      steps: detailFreightProjection({ afterLevers: chain.final, evolution: projection.evolutionPopulation, projectionStages }),
    },
  }
}

export { combineFreightLevers }
export type { FreightProjectionStage }
