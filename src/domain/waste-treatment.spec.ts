import { describe, expect, it } from 'vitest'
import { quantity } from './units.ts'
import {
  calculateWasteEmissions,
  calculateWasteEmissionsReduction,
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
