import { describe, expect, it } from 'vitest'
import { quantity } from '../../domain/units.ts'
import type { WasteTypeTreatment } from '../../domain/waste-treatment.ts'
import { applyDechetsModeDeTraitement } from './apply-dechets-mode-de-traitement.ts'
import type { TreatmentShifts } from './calculate-dechets-mode-de-traitement-reduction.ts'

const RESIDUAL_WASTE: WasteTypeTreatment = {
  wasteCode: '20 03 01',
  storageTonnes: quantity<'Tonnes'>('1000'),
  incinerationTonnes: quantity<'Tonnes'>('500'),
  storageEmissionFactor: quantity<'KgCo2ePerTonne'>('412'),
  incinerationEmissionFactor: quantity<'KgCo2ePerTonne'>('374'),
}

const SHIFTS: TreatmentShifts = {
  storageToIncineration: quantity<'Fraction'>('0.2'),
  storageToMaterialRecovery: quantity<'Fraction'>('0.1'),
  incinerationToMaterialRecovery: quantity<'Fraction'>('0.1'),
}

function tonnesAfter(wasteType: WasteTypeTreatment, shifts: TreatmentShifts = SHIFTS) {
  const [after] = applyDechetsModeDeTraitement({ wasteTypes: [wasteType], shifts })
  return [after?.storageTonnes.toFixed(), after?.incinerationTonnes.toFixed()]
}

describe('applyDechetsModeDeTraitement', () => {
  it('déplace les tonnes : 1 000 t stockées et 500 t incinérées deviennent 700 t et 650 t, 150 t étant valorisées', () => {
    expect(tonnesAfter(RESIDUAL_WASTE)).toEqual(['700', '650'])
  })

  it('ne change rien sans aucun déplacement', () => {
    const noShift: TreatmentShifts = {
      storageToIncineration: quantity<'Fraction'>('0'),
      storageToMaterialRecovery: quantity<'Fraction'>('0'),
      incinerationToMaterialRecovery: quantity<'Fraction'>('0'),
    }
    expect(tonnesAfter(RESIDUAL_WASTE, noShift)).toEqual(['1000', '500'])
  })

  it('ne déplace pas le stockage vers l’incinération quand le facteur de l’incinération manque', () => {
    const withoutIncinerationFactor = { ...RESIDUAL_WASTE, incinerationEmissionFactor: undefined }
    expect(tonnesAfter(withoutIncinerationFactor)).toEqual(['900', '450'])
  })

  it('ne déplace pas le stockage vers l’incinération quand le facteur du stockage manque', () => {
    const withoutStorageFactor = { ...RESIDUAL_WASTE, storageEmissionFactor: undefined }
    expect(tonnesAfter(withoutStorageFactor)).toEqual(['900', '450'])
  })

  it('garde le code et les facteurs', () => {
    const [after] = applyDechetsModeDeTraitement({ wasteTypes: [RESIDUAL_WASTE], shifts: SHIFTS })
    expect(after).toMatchObject({ wasteCode: '20 03 01' })
    expect([after?.storageEmissionFactor?.toFixed(), after?.incinerationEmissionFactor?.toFixed()]).toEqual([
      '412',
      '374',
    ])
  })

  it('ne change pas l’état reçu', () => {
    applyDechetsModeDeTraitement({ wasteTypes: [RESIDUAL_WASTE], shifts: SHIFTS })
    expect(RESIDUAL_WASTE.storageTonnes.toFixed()).toBe('1000')
  })

  it('renvoie un état vide sans aucun déchet', () => {
    expect(applyDechetsModeDeTraitement({ wasteTypes: [], shifts: SHIFTS })).toEqual([])
  })
})
