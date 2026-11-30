import { describe, expect, it } from 'vitest'
import type { FreightState } from '../../domain/freight-transport.ts'
import { quantity } from '../../domain/units.ts'
import {
  applyTransportMarchandisesElectrification,
  calculateElectrifiedShare,
} from './apply-transport-marchandises-electrification.ts'

const STATE: FreightState = {
  roadTonneKilometres: quantity<'TonneKilometres'>('1000000'),
  railTonneKilometres: quantity<'TonneKilometres'>('0'),
  waterwayTonneKilometres: quantity<'TonneKilometres'>('0'),
  thermalEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.08'),
  electricEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.0467'),
  zeroEmissionShare: quantity<'Fraction'>('0.25'),
  railEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.006442462'),
  waterwayEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.0206283'),
}

function zeroEmissionShareAfter(requested: string, state: FreightState = STATE): string {
  return applyTransportMarchandisesElectrification({
    state,
    requestedElectrifiedShare: quantity<'Fraction'>(requested),
  }).zeroEmissionShare.toFixed()
}

describe('applyTransportMarchandisesElectrification', () => {
  it('ajoute la part demandée à la part du parc à zéro émission : 25 % et 20 % donnent 45 %', () => {
    expect(zeroEmissionShareAfter('0.2')).toBe('0.45')
  })

  it('plafonne la part demandée à la part thermique : 90 % demandés dans un parc à 25 % de zéro émission donnent 100 %', () => {
    expect(zeroEmissionShareAfter('0.9')).toBe('1')
  })

  it('ne change rien sans électrification', () => {
    expect(zeroEmissionShareAfter('0')).toBe('0.25')
  })

  it('ne laisse rien à électrifier dans un parc tout zéro émission', () => {
    const allElectric = { ...STATE, zeroEmissionShare: quantity<'Fraction'>('1') }
    expect(zeroEmissionShareAfter('0.1', allElectric)).toBe('1')
  })

  it('ne change que la part du parc à zéro émission', () => {
    const after = applyTransportMarchandisesElectrification({
      state: STATE,
      requestedElectrifiedShare: quantity<'Fraction'>('0.2'),
    })
    expect({ ...after, zeroEmissionShare: STATE.zeroEmissionShare }).toEqual(STATE)
  })
})

describe('calculateElectrifiedShare', () => {
  it.each([
    ['garde la part demandée quand elle tient dans le parc thermique', '0.5', '0.25', '0.5'],
    ['plafonne la part demandée à la part thermique', '0.9', '0.25', '0.75'],
    ['accepte exactement la part thermique', '0.75', '0.25', '0.75'],
    ['ne laisse rien à électrifier dans un parc tout zéro émission', '0.1', '1', '0'],
  ])('%s', (_label, requested, zeroEmission, expected) => {
    expect(
      calculateElectrifiedShare({
        requested: quantity<'Fraction'>(requested),
        zeroEmissionShare: quantity<'Fraction'>(zeroEmission),
      }).toFixed(),
    ).toBe(expected)
  })
})
