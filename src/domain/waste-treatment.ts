import type BigNumber from 'bignumber.js'
import { sum, toBig } from './big-number.ts'
import { KILOGRAMS_PER_TONNE } from './mass-conversions.ts'
import {
  quantity,
  type KgCo2ePerTonne,
  type Tonnes,
  type TonnesCo2ePerYear,
} from './units.ts'

type WasteTypeTreatment = {
  readonly wasteCode: string
  readonly storageTonnes: Tonnes
  readonly incinerationTonnes: Tonnes
  readonly storageEmissionFactor: KgCo2ePerTonne | undefined
  readonly incinerationEmissionFactor: KgCo2ePerTonne | undefined
}

// Source : FE_déchets, « — » pour un facteur absent de la Base Empreinte : le terme concerné n'est pas calculé, soit zéro (choix de conception, non validé)
const NO_EMISSIONS_KG: BigNumber = toBig('0')

function calculateModeEmissionsKg({
  tonnes,
  emissionFactor,
}: {
  tonnes: Tonnes
  emissionFactor: KgCo2ePerTonne | undefined
}): BigNumber {
  if (emissionFactor === undefined) return NO_EMISSIONS_KG
  return tonnes.times(emissionFactor)
}

function calculateWasteTypeEmissionsKg(wasteType: WasteTypeTreatment): BigNumber {
  const storageKg = calculateModeEmissionsKg({
    tonnes: wasteType.storageTonnes,
    emissionFactor: wasteType.storageEmissionFactor,
  })
  const incinerationKg = calculateModeEmissionsKg({
    tonnes: wasteType.incinerationTonnes,
    emissionFactor: wasteType.incinerationEmissionFactor,
  })
  return sum([storageKg, incinerationKg])
}

function calculateWasteEmissions(wasteTypes: readonly WasteTypeTreatment[]): TonnesCo2ePerYear {
  const emissionsKg = sum(wasteTypes.map(calculateWasteTypeEmissionsKg))
  return quantity<'TonnesCo2ePerYear'>(emissionsKg.dividedBy(KILOGRAMS_PER_TONNE).toFixed())
}

function calculateWasteEmissionsReduction({
  before,
  after,
}: {
  before: readonly WasteTypeTreatment[]
  after: readonly WasteTypeTreatment[]
}): TonnesCo2ePerYear {
  const emissionsBefore = calculateWasteEmissions(before)
  const emissionsAfter = calculateWasteEmissions(after)
  const reduction = emissionsBefore.minus(emissionsAfter)
  return quantity<'TonnesCo2ePerYear'>(reduction.toFixed())
}

function scaleWasteTreatment({
  wasteTypes,
  factor,
}: {
  wasteTypes: readonly WasteTypeTreatment[]
  factor: BigNumber
}): readonly WasteTypeTreatment[] {
  return wasteTypes.map((wasteType) => ({
    ...wasteType,
    storageTonnes: quantity<'Tonnes'>(wasteType.storageTonnes.times(factor).toFixed()),
    incinerationTonnes: quantity<'Tonnes'>(wasteType.incinerationTonnes.times(factor).toFixed()),
  }))
}

export {
  calculateWasteEmissions,
  calculateWasteEmissionsReduction,
  NO_EMISSIONS_KG,
  scaleWasteTreatment,
}
export type { WasteTypeTreatment }
