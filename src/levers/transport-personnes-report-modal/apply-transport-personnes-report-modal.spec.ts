import { describe, expect, it } from 'vitest'
import {
  calculatePassengerEmissions,
  createPassengerState,
  type PassengerState,
} from '../../domain/passenger-transport.ts'
import { quantity } from '../../domain/units.ts'
import { applyTransportPersonnesReportModal } from './apply-transport-personnes-report-modal.ts'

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
  carToPublicTransport: quantity<'Fraction'>('0.1'),
  carToActiveModes: quantity<'Fraction'>('0.05'),
  publicTransportToActiveModes: quantity<'Fraction'>('0.2'),
}

describe('applyTransportPersonnesReportModal', () => {
  it('déplace la voiture : 15 % quittent la voiture, 10 % arrivent en transport collectif, 20 % du transport collectif passent aux modes actifs', () => {
    const after = applyTransportPersonnesReportModal({ state: STATE, fractions: FRACTIONS })
    expect([after.carWeeklyPassengerKm.toFixed(), after.publicTransportWeeklyPassengerKm.toFixed()]).toEqual([
      '850000',
      '500000',
    ])
  })

  it('donne 6 126,45 tCO2e au lieu de 6 908,55', () => {
    const after = applyTransportPersonnesReportModal({ state: STATE, fractions: FRACTIONS })
    expect(calculatePassengerEmissions(after).toFixed()).toBe('6126.45')
  })

  it('ne change rien sans report', () => {
    const none = {
      carToPublicTransport: quantity<'Fraction'>('0'),
      carToActiveModes: quantity<'Fraction'>('0'),
      publicTransportToActiveModes: quantity<'Fraction'>('0'),
    }
    expect(applyTransportPersonnesReportModal({ state: STATE, fractions: none })).toEqual(STATE)
  })
})
