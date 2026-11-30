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
import { chainStages, toOutput, type Stage } from './chain-stages.ts'
import type { LeverCombination } from './combination.ts'
import { projectPopulation } from './project-population.ts'
import type { ScenarioMarchandisesRequest } from './scenario-marchandises-request.ts'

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

function combineFreightLevers({
  state,
  parameters,
  emissionFactorRatios,
}: {
  state: FreightState
  parameters: FreightParameters
  emissionFactorRatios?: EmissionFactorRatios
}): LeverCombination {
  const chain = chainStages({
    initial: state,
    stages: toStages(parameters),
    calculateReduction: calculateFreightEmissionsReduction,
  })
  const totalReduction = calculateFreightEmissionsReduction({ before: state, after: chain.final })
  const combination: LeverCombination = {
    baselineEmissions: toOutput(calculateFreightEmissions(state)),
    reduction: toOutput(totalReduction),
    steps: chain.steps,
  }
  const { projection } = parameters
  if (projection === undefined) return combination
  const horizonYear = projection.anneeHorizon
  return {
    ...combination,
    projection: {
      ...(horizonYear === undefined ? {} : { horizonYear: horizonYear.toFixed() }),
      ...projectPopulation({
        initial: state,
        final: chain.final,
        evolution: projection.evolutionPopulation,
        scale: ({ state: toScale, factor }) => {
          const withPopulation = scaleFreightTransport({ state: toScale, factor })
          return emissionFactorRatios === undefined
            ? withPopulation
            : scaleFreightEmissionFactors({ state: withPopulation, ratios: emissionFactorRatios })
        },
        calculateEmissions: calculateFreightEmissions,
        calculateReduction: calculateFreightEmissionsReduction,
      }),
    },
  }
}

export { combineFreightLevers }
