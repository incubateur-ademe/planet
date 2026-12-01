import { describe, expect, it } from 'vitest'
import { quantity } from '../../domain/units.ts'
import { calculateRemainingEnergyEmissions } from './calculate-remaining-energy-emissions.ts'

describe('calculateRemainingEnergyEmissions', () => {
  it('garde la part de consommation non réduite : 1 000 MWh d’électricité réduits de 50 % à 0,0349806 kgCO2e/kWh font 17,4903 tCO2e, 1 000 MWh de chaleur non réduits à 0,2 font 200', () => {
    const result = calculateRemainingEnergyEmissions({
      reductionFractions: {
        electricity: quantity<'ReductionFraction'>('0.5'),
        naturalGas: quantity<'Fraction'>('1'),
        heat: quantity<'Fraction'>('0'),
      },
      consumption: {
        electricity: quantity<'MegawattHours'>('1000'),
        naturalGas: quantity<'MegawattHours'>('1000'),
        petroleumProducts: quantity<'MegawattHours'>('1000'),
        heat: quantity<'MegawattHours'>('1000'),
      },
      heatEmissionFactor: quantity<'KgCo2ePerKwh'>('0.2'),
    })
    expect([result.electricity.toFixed(), result.naturalGas.toFixed(), result.heat.toFixed()]).toEqual([
      '17.4903',
      '0',
      '200',
    ])
  })
})
