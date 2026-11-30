import { describe, expect, it } from 'vitest'
import type { FreightState } from '../../domain/freight-transport.ts'
import { quantity } from '../../domain/units.ts'
import { applyTransportMarchandisesSobrieteLogistique } from './apply-transport-marchandises-sobriete-logistique.ts'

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

describe('applyTransportMarchandisesSobrieteLogistique', () => {
  it('retire la part réduite des t.km routières : 10 % de 1 000 000 t.km laissent 900 000 t.km', () => {
    const after = applyTransportMarchandisesSobrieteLogistique({
      state: STATE,
      roadFreightReduction: quantity<'Fraction'>('0.1'),
    })
    expect(after.roadTonneKilometres.toFixed()).toBe('900000')
  })

  it('supprime tout le transport routier à 100 %', () => {
    const after = applyTransportMarchandisesSobrieteLogistique({
      state: STATE,
      roadFreightReduction: quantity<'Fraction'>('1'),
    })
    expect(after.roadTonneKilometres.toFixed()).toBe('0')
  })

  it('ne change que les t.km routières', () => {
    const after = applyTransportMarchandisesSobrieteLogistique({
      state: STATE,
      roadFreightReduction: quantity<'Fraction'>('0.1'),
    })
    expect({ ...after, roadTonneKilometres: STATE.roadTonneKilometres }).toEqual(STATE)
  })

  it('ne change pas l’état reçu', () => {
    applyTransportMarchandisesSobrieteLogistique({
      state: STATE,
      roadFreightReduction: quantity<'Fraction'>('0.5'),
    })
    expect(STATE.roadTonneKilometres.toFixed()).toBe('1000000')
  })
})
