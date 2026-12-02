import type BigNumber from 'bignumber.js'
import {
  calculateResidentialEmissionsReduction,
  evolveResidentialState,
  type ResidentialEvolution,
  type ResidentialState,
} from '../domain/residential-energy.ts'
import type { ProjectionStep } from './combination.ts'
import { detailProjection } from './detail-projection.ts'
import { NO_DECARBONATION } from './no-decarbonation.ts'

function detailResidentialProjection({
  afterLevers,
  habitedSurfaceFactor,
  evolution,
  entered,
}: {
  afterLevers: ResidentialState
  habitedSurfaceFactor: BigNumber
  evolution: ResidentialEvolution
  entered: { readonly heat: boolean; readonly rebound: boolean }
}): readonly ProjectionStep[] {
  const surfaceOnly: ResidentialEvolution = {
    electricityFactorReduction: NO_DECARBONATION,
    naturalGasFactorReduction: NO_DECARBONATION,
    heatFactorReduction: NO_DECARBONATION,
    reboundIncrease: NO_DECARBONATION,
  }
  const withMix = {
    ...surfaceOnly,
    electricityFactorReduction: evolution.electricityFactorReduction,
    naturalGasFactorReduction: evolution.naturalGasFactorReduction,
  }
  const withHeat = { ...withMix, heatFactorReduction: evolution.heatFactorReduction }
  const reach = (partial: ResidentialEvolution): ResidentialState =>
    evolveResidentialState({ state: afterLevers, scaleFactor: habitedSurfaceFactor, evolution: partial })
  return detailProjection({
    start: afterLevers,
    stages: [
      { evolution: 'habited_surface', applied: true, reached: reach(surfaceOnly) },
      { evolution: 'electricity_gas_mix', applied: true, reached: reach(withMix) },
      { evolution: 'heat_networks', applied: entered.heat, reached: reach(withHeat) },
      { evolution: 'rebound_effect', applied: entered.rebound, reached: reach(evolution) },
    ],
    calculateReduction: calculateResidentialEmissionsReduction,
  })
}

export { detailResidentialProjection }
