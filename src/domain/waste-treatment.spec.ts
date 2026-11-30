import { describe, expect, it } from 'vitest'
import { toBig } from './big-number.ts'
import { quantity } from './units.ts'
import {
  calculateWasteEmissions,
  calculateWasteEmissionsReduction,
  scaleWasteTreatment,
  type WasteTypeTreatment,
} from './waste-treatment.ts'

const RESIDUAL_WASTE: WasteTypeTreatment = {
  wasteCode: '20 03 01',
  storageTonnes: quantity<'Tonnes'>('1000'),
  incinerationTonnes: quantity<'Tonnes'>('500'),
  storageEmissionFactor: quantity<'KgCo2ePerTonne'>('412'),
  incinerationEmissionFactor: quantity<'KgCo2ePerTonne'>('374'),
}

describe('calculateWasteEmissions', () => {
  it('additionne le stockage et l’incinération : 412 000 + 187 000 kgCO2e, soit 599 tCO2e', () => {
    expect(calculateWasteEmissions([RESIDUAL_WASTE]).toFixed()).toBe('599')
  })

  it('additionne les types de déchets', () => {
    const glass: WasteTypeTreatment = {
      ...RESIDUAL_WASTE,
      wasteCode: '20 01 02',
      storageTonnes: quantity<'Tonnes'>('10'),
      incinerationTonnes: quantity<'Tonnes'>('0'),
      storageEmissionFactor: quantity<'KgCo2ePerTonne'>('41'),
    }
    expect(calculateWasteEmissions([RESIDUAL_WASTE, glass]).toFixed()).toBe('599.41')
  })

  it('ignore les tonnes dont le facteur du stockage manque', () => {
    const withoutStorageFactor = { ...RESIDUAL_WASTE, storageEmissionFactor: undefined }
    expect(calculateWasteEmissions([withoutStorageFactor]).toFixed()).toBe('187')
  })

  it('ignore les tonnes dont le facteur de l’incinération manque', () => {
    const withoutIncinerationFactor = { ...RESIDUAL_WASTE, incinerationEmissionFactor: undefined }
    expect(calculateWasteEmissions([withoutIncinerationFactor]).toFixed()).toBe('412')
  })

  it('renvoie zéro sans aucun déchet', () => {
    expect(calculateWasteEmissions([]).toFixed()).toBe('0')
  })
})

describe('calculateWasteEmissionsReduction', () => {
  it('est la différence des émissions avant et après : 599 − 531,5 = 67,5 tCO2e', () => {
    const after: WasteTypeTreatment = {
      ...RESIDUAL_WASTE,
      storageTonnes: quantity<'Tonnes'>('700'),
      incinerationTonnes: quantity<'Tonnes'>('650'),
    }
    expect(calculateWasteEmissionsReduction({ before: [RESIDUAL_WASTE], after: [after] }).toFixed()).toBe(
      '67.5',
    )
  })

  it('est négative quand les émissions augmentent', () => {
    const after = { ...RESIDUAL_WASTE, storageTonnes: quantity<'Tonnes'>('1100') }
    expect(
      calculateWasteEmissionsReduction({ before: [RESIDUAL_WASTE], after: [after] }).isNegative(),
    ).toBe(true)
  })
})

describe('scaleWasteTreatment', () => {
  it('multiplie les tonnes de chaque mode : 1 000 t et 500 t deviennent 1 050 t et 525 t à ×1,05', () => {
    const [scaled] = scaleWasteTreatment({ wasteTypes: [RESIDUAL_WASTE], factor: toBig('1.05') })
    expect([scaled?.storageTonnes.toFixed(), scaled?.incinerationTonnes.toFixed()]).toEqual(['1050', '525'])
  })

  it('garde le code et les facteurs, y compris un facteur absent', () => {
    const withoutFactor = { ...RESIDUAL_WASTE, storageEmissionFactor: undefined }
    const [scaled] = scaleWasteTreatment({ wasteTypes: [withoutFactor], factor: toBig('0.9') })
    expect(scaled).toMatchObject({ wasteCode: '20 03 01', storageEmissionFactor: undefined })
    expect(scaled?.incinerationEmissionFactor?.toFixed()).toBe('374')
  })

  it('ne change pas l’état reçu', () => {
    scaleWasteTreatment({ wasteTypes: [RESIDUAL_WASTE], factor: toBig('2') })
    expect(RESIDUAL_WASTE.storageTonnes.toFixed()).toBe('1000')
  })

  it('renvoie un état vide sans aucun déchet', () => {
    expect(scaleWasteTreatment({ wasteTypes: [], factor: toBig('2') })).toEqual([])
  })
})
