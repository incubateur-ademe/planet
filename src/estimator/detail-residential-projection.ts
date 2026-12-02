import type BigNumber from 'bignumber.js'
import {
  calculateResidentialEmissionsReduction,
  evolveResidentialState,
  type ResidentialEvolution,
  type ResidentialState,
} from '../domain/residential-energy.ts'
import { toOutput } from './chain-stages.ts'
import type { ProjectionEvolution, ProjectionStep } from './combination.ts'
import { NO_DECARBONATION } from './no-decarbonation.ts'

type ResidentialProjectionStage = {
  readonly evolution: ProjectionEvolution
  readonly applied: boolean
  readonly reached: ResidentialEvolution
}

function toStages({
  evolution,
  entered,
}: {
  evolution: ResidentialEvolution
  entered: { readonly electricity: boolean; readonly heat: boolean; readonly rebound: boolean }
}): readonly ResidentialProjectionStage[] {
  const surfaceOnly: ResidentialEvolution = {
    electricityFactorReduction: NO_DECARBONATION,
    naturalGasFactorReduction: NO_DECARBONATION,
    heatFactorReduction: NO_DECARBONATION,
    reboundIncrease: NO_DECARBONATION,
  }
  const withElectricity = { ...surfaceOnly, electricityFactorReduction: evolution.electricityFactorReduction }
  const withGas = { ...withElectricity, naturalGasFactorReduction: evolution.naturalGasFactorReduction }
  const withHeat = { ...withGas, heatFactorReduction: evolution.heatFactorReduction }
  return [
    { evolution: 'habited_surface', applied: true, reached: surfaceOnly },
    { evolution: 'electricity_mix', applied: entered.electricity, reached: withElectricity },
    { evolution: 'gas_mix', applied: true, reached: withGas },
    { evolution: 'heat_networks', applied: entered.heat, reached: withHeat },
    { evolution: 'rebound_effect', applied: entered.rebound, reached: evolution },
  ]
}

function detailResidentialProjection({
  afterLevers,
  habitedSurfaceFactor,
  evolution,
  entered,
}: {
  afterLevers: ResidentialState
  habitedSurfaceFactor: BigNumber
  evolution: ResidentialEvolution
  entered: { readonly electricity: boolean; readonly heat: boolean; readonly rebound: boolean }
}): readonly ProjectionStep[] {
  type Detail = { readonly previous: ResidentialState; readonly steps: readonly ProjectionStep[] }
  return toStages({ evolution, entered }).reduce<Detail>(
    ({ previous, steps }, stage) => {
      const reached = evolveResidentialState({ state: afterLevers, scaleFactor: habitedSurfaceFactor, evolution: stage.reached })
      if (!stage.applied) return { previous: reached, steps }
      const step: ProjectionStep = {
        evolution: stage.evolution,
        reduction: toOutput(calculateResidentialEmissionsReduction({ before: previous, after: reached })),
        cumulativeReduction: toOutput(calculateResidentialEmissionsReduction({ before: afterLevers, after: reached })),
      }
      return { previous: reached, steps: [...steps, step] }
    },
    { previous: afterLevers, steps: [] },
  ).steps
}

export { detailResidentialProjection }
