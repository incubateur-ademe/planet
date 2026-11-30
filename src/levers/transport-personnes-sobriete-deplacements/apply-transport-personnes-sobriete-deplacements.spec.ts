import { describe, expect, it } from 'vitest'
import {
  calculatePassengerEmissions,
  createPassengerState,
  type PassengerState,
} from '../../domain/passenger-transport.ts'
import { quantity } from '../../domain/units.ts'
import { applyTransportPersonnesSobrieteDeplacements } from './apply-transport-personnes-sobriete-deplacements.ts'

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

describe('applyTransportPersonnesSobrieteDeplacements', () => {
  it('retire 10 % des passagers.km de la voiture et du transport collectif : 1 000 000 et 500 000 deviennent 900 000 et 450 000', () => {
    const after = applyTransportPersonnesSobrieteDeplacements({
      state: STATE,
      distanceReduction: quantity<'Fraction'>('0.1'),
    })
    expect([after.carWeeklyPassengerKm.toFixed(), after.publicTransportWeeklyPassengerKm.toFixed()]).toEqual([
      '900000',
      '450000',
    ])
  })

  it('donne 6 217,695 tCO2e au lieu de 6 908,55', () => {
    const after = applyTransportPersonnesSobrieteDeplacements({
      state: STATE,
      distanceReduction: quantity<'Fraction'>('0.1'),
    })
    expect(calculatePassengerEmissions(after).toFixed()).toBe('6217.695')
  })

  it('ne change pas les facteurs d’émission', () => {
    const after = applyTransportPersonnesSobrieteDeplacements({
      state: STATE,
      distanceReduction: quantity<'Fraction'>('0.5'),
    })
    expect({
      ...after,
      carWeeklyPassengerKm: STATE.carWeeklyPassengerKm,
      publicTransportWeeklyPassengerKm: STATE.publicTransportWeeklyPassengerKm,
    }).toEqual(STATE)
  })
})
