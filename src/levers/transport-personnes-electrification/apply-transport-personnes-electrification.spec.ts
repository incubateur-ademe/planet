import { describe, expect, it } from 'vitest'
import {
  calculatePassengerEmissions,
  createPassengerState,
  type PassengerState,
} from '../../domain/passenger-transport.ts'
import { quantity } from '../../domain/units.ts'
import { applyTransportPersonnesElectrification } from './apply-transport-personnes-electrification.ts'

const STATE: PassengerState = createPassengerState({
  flows: {
    carWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>('1000000'),
    publicTransportWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>('500000'),
    carEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.14'),
    busEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.8'),
  },
  railShare: quantity<'Fraction'>('0.25'),
  railEmissionFactor: quantity<'KgCo2ePerPassengerKilometre'>('0.02'),
  thermalFleet: {
    carThermalEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.15'),
    busThermalEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.85'),
    carThermalFleetShare: quantity<'Fraction'>('0.9'),
    busThermalFleetShare: quantity<'Fraction'>('0.9'),
  },
})

function fractions(car: string, bus: string) {
  return {
    carElectrification: quantity<'Fraction'>(car),
    busElectrification: quantity<'Fraction'>(bus),
  }
}

describe('applyTransportPersonnesElectrification', () => {
  it('électrifie 40 % des bus : 0,08 par passager.km devient 0,08 − 0,4 × (0,085 − 0,006403) = 0,0485612', () => {
    const after = applyTransportPersonnesElectrification({ state: STATE, fractions: fractions('0.5', '0.4') })
    expect(after.busEmissionFactor.toFixed()).toBe('0.0485612')
  })

  it('donne 3 668,12 tCO2e au lieu de 6 908,55', () => {
    const after = applyTransportPersonnesElectrification({ state: STATE, fractions: fractions('0.5', '0.4') })
    expect(calculatePassengerEmissions(after).decimalPlaces(2).toFixed()).toBe('3668.12')
  })

  it('plafonne à la part thermique du parc : 100 % demandés pour 90 % de voitures thermiques donnent 90 %', () => {
    const after = applyTransportPersonnesElectrification({ state: STATE, fractions: fractions('1', '0') })
    expect(after.carThermalFleetShare.toFixed()).toBe('0')
    expect(calculatePassengerEmissions(after).decimalPlaces(2).toFixed()).toBe('2182.25')
  })

  it('retire la part électrifiée de la part thermique : 0,9 − 0,5 = 0,4 et 0,9 − 0,4 = 0,5', () => {
    const after = applyTransportPersonnesElectrification({ state: STATE, fractions: fractions('0.5', '0.4') })
    expect([after.carThermalFleetShare.toFixed(), after.busThermalFleetShare.toFixed()]).toEqual(['0.4', '0.5'])
  })

  it('ne change rien sans électrification', () => {
    expect(applyTransportPersonnesElectrification({ state: STATE, fractions: fractions('0', '0') })).toEqual(STATE)
  })
})
