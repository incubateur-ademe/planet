import { describe, expect, it } from 'vitest'
import { quantity } from '../../domain/units.ts'
import type { WasteTypeTreatment } from '../../domain/waste-treatment.ts'
import { applyDechetsSobriete } from './apply-dechets-sobriete.ts'
import type { WasteReductions } from './calculate-dechets-sobriete-reduction.ts'

const AFTER_MODE_CHANGE: WasteTypeTreatment = {
  wasteCode: '20 03 01',
  storageTonnes: quantity<'Tonnes'>('700'),
  incinerationTonnes: quantity<'Tonnes'>('650'),
  storageEmissionFactor: quantity<'KgCo2ePerTonne'>('412'),
  incinerationEmissionFactor: quantity<'KgCo2ePerTonne'>('374'),
}

const TEN_PERCENT: WasteReductions = {
  storage: quantity<'Fraction'>('0.1'),
  incineration: quantity<'Fraction'>('0.1'),
}

describe('applyDechetsSobriete', () => {
  it('retire 10 % des tonnes de chaque mode : 700 t et 650 t deviennent 630 t et 585 t', () => {
    const [after] = applyDechetsSobriete({ wasteTypes: [AFTER_MODE_CHANGE], reductions: TEN_PERCENT })
    expect([after?.storageTonnes.toFixed(), after?.incinerationTonnes.toFixed()]).toEqual(['630', '585'])
  })

  it('applique une réduction différente à chaque mode', () => {
    const [after] = applyDechetsSobriete({
      wasteTypes: [AFTER_MODE_CHANGE],
      reductions: { storage: quantity<'Fraction'>('0.5'), incineration: quantity<'Fraction'>('0') },
    })
    expect([after?.storageTonnes.toFixed(), after?.incinerationTonnes.toFixed()]).toEqual(['350', '650'])
  })

  it('garde le code, les facteurs et les types sans facteur', () => {
    const withoutFactor = { ...AFTER_MODE_CHANGE, storageEmissionFactor: undefined }
    const [after] = applyDechetsSobriete({ wasteTypes: [withoutFactor], reductions: TEN_PERCENT })
    expect(after).toMatchObject({ wasteCode: '20 03 01', storageEmissionFactor: undefined })
    expect(after?.incinerationEmissionFactor?.toFixed()).toBe('374')
  })

  it('ne change pas l’état reçu', () => {
    applyDechetsSobriete({ wasteTypes: [AFTER_MODE_CHANGE], reductions: TEN_PERCENT })
    expect(AFTER_MODE_CHANGE.storageTonnes.toFixed()).toBe('700')
  })

  it('renvoie un état vide sans aucun déchet', () => {
    expect(applyDechetsSobriete({ wasteTypes: [], reductions: TEN_PERCENT })).toEqual([])
  })
})
