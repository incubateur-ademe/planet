import { describe, expect, it } from 'vitest'
import { quantity } from '../../domain/units.ts'
import { freightStateOf } from '../../testing/freight-state.ts'
import { calculateTransportMarchandisesElectrificationReduction } from './calculate-transport-marchandises-electrification-reduction.ts'

function reductionOf({
  share = '0.2',
  tonneKilometres = '1000000',
  thermal = '0.08',
  electric = '0.0467',
}: {
  share?: string
  tonneKilometres?: string
  thermal?: string
  electric?: string
}): string {
  return calculateTransportMarchandisesElectrificationReduction({
    state: freightStateOf({ tonneKilometres, thermal, electric }),
    requestedElectrifiedShare: quantity<'Fraction'>(share),
  }).toFixed()
}

describe('calculateTransportMarchandisesElectrificationReduction', () => {
  it('évite 6,66 tCO2e : 20 % de 1 000 000 t.km électrifiés, de 0,08 à 0,0467 kgCO2e/t.km', () => {
    expect(reductionOf({})).toBe('6.66')
  })

  it('évite 33,3 tCO2e quand tout le parc thermique est électrifié', () => {
    expect(reductionOf({ share: '1' })).toBe('33.3')
  })

  it('évite zéro sans électrification', () => {
    expect(reductionOf({ share: '0' })).toBe('0')
  })

  it('donne un résultat négatif quand le facteur électrique dépasse le thermique : −6,66 tCO2e', () => {
    expect(reductionOf({ thermal: '0.0467', electric: '0.08' })).toBe('-6.66')
  })
})
