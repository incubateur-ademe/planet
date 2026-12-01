import type BigNumber from 'bignumber.js'
import {
  convertToKgPerKwh,
  ELECTRICITY_APPLIED_EMISSION_FACTOR,
  NATURAL_GAS_EMISSION_FACTOR,
} from '../../domain/emission-factors.ts'
import type { Fraction, KgCo2ePerKwh, MegawattHours, ReductionFraction } from '../../domain/units.ts'
import type { ReductionFractions } from './calculate-batiments-machines-agricoles-reduction.ts'
import type { AgriculturalConsumption } from './data/agricultural-consumption.ts'
import { toBig } from '../../domain/big-number.ts'

type RemainingEnergyEmissions = {
  readonly electricity: BigNumber
  readonly naturalGas: BigNumber
  readonly heat: BigNumber
}

// Source : élément neutre de la soustraction « 1 − fraction de réduction », pour les consommations qui restent après le levier
const ONE: BigNumber = toBig('1')

function calculateRemainingEmissions({
  consumption,
  reductionFraction,
  emissionFactor,
}: {
  consumption: MegawattHours
  reductionFraction: Fraction | ReductionFraction
  emissionFactor: KgCo2ePerKwh
}): BigNumber {
  const remainingShare = ONE.minus(reductionFraction)
  const remainingConsumption = consumption.times(remainingShare)
  return remainingConsumption.times(emissionFactor)
}

function calculateRemainingEnergyEmissions({
  reductionFractions,
  consumption,
  heatEmissionFactor,
}: {
  reductionFractions: Omit<ReductionFractions, 'petroleumProducts'>
  consumption: AgriculturalConsumption
  heatEmissionFactor: KgCo2ePerKwh
}): RemainingEnergyEmissions {
  return {
    electricity: calculateRemainingEmissions({
      consumption: consumption.electricity,
      reductionFraction: reductionFractions.electricity,
      emissionFactor: ELECTRICITY_APPLIED_EMISSION_FACTOR,
    }),
    naturalGas: calculateRemainingEmissions({
      consumption: consumption.naturalGas,
      reductionFraction: reductionFractions.naturalGas,
      emissionFactor: convertToKgPerKwh(NATURAL_GAS_EMISSION_FACTOR),
    }),
    heat: calculateRemainingEmissions({
      consumption: consumption.heat,
      reductionFraction: reductionFractions.heat,
      emissionFactor: heatEmissionFactor,
    }),
  }
}

export { calculateRemainingEnergyEmissions }
export type { RemainingEnergyEmissions }
