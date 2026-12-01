import { describe, expect, it } from 'vitest'
import {
  calculatePassengerEmissions,
  createPassengerState,
  type PassengerState,
} from '../../domain/passenger-transport.ts'
import { quantity } from '../../domain/units.ts'
import { applyTransportPersonnesEfficacite } from './apply-transport-personnes-efficacite.ts'

const STATE: PassengerState = createPassengerState({
  flows: {
    carWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>('1000000'),
    publicTransportWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>('500000'),
    carEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.14'),
    busEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.8'),
  },
  railShare: quantity<'Fraction'>('0.25'),
  railEmissionFactor: quantity<'KgCo2ePerPassengerKilometre'>('0.02'),
})

const FRACTIONS = {
  carEcodrivingApplication: quantity<'Fraction'>('1'),
  busEcodrivingApplication: quantity<'Fraction'>('0'),
  carPassengerIncrease: quantity<'RelativeChange'>('0'),
  busPassengerIncrease: quantity<'RelativeChange'>('0.25'),
}

describe('applyTransportPersonnesEfficacite', () => {
  it('baisse le facteur de la voiture de 10 % (écoconduite) et celui du bus de 20 % (+25 % de passagers) : 0,1 devient 0,09 et 0,08 devient 0,064 par passager.km', () => {
    const after = applyTransportPersonnesEfficacite({ state: STATE, fractions: FRACTIONS })
    expect([after.carEmissionFactor.toFixed(), after.busEmissionFactor.toFixed()]).toEqual(['0.09', '0.064'])
  })

  it('baisse de même les facteurs thermique et électrique du bus : 0,08 devient 0,064 et 0,006403 devient 0,0051224', () => {
    const after = applyTransportPersonnesEfficacite({ state: STATE, fractions: FRACTIONS })
    expect([after.busThermalEmissionFactor.toFixed(), after.busElectricEmissionFactor.toFixed()]).toEqual([
      '0.064',
      '0.0051224',
    ])
  })

  it('donne 6 074,31 tCO2e au lieu de 6 908,55, sans toucher au ferroviaire', () => {
    const after = applyTransportPersonnesEfficacite({ state: STATE, fractions: FRACTIONS })
    expect(calculatePassengerEmissions(after).toFixed()).toBe('6074.31')
  })

  it('ne change ni les passagers.km ni la part ferroviaire', () => {
    const after = applyTransportPersonnesEfficacite({ state: STATE, fractions: FRACTIONS })
    expect([
      after.carWeeklyPassengerKm.toFixed(),
      after.publicTransportWeeklyPassengerKm.toFixed(),
      after.railShare.toFixed(),
      after.railEmissionFactor.toFixed(),
    ]).toEqual(['1000000', '500000', '0.25', '0.02'])
  })
})
