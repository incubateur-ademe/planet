import type BigNumber from 'bignumber.js'
import { toBig } from '../../domain/big-number.ts'
import { quantity, type Fraction } from '../../domain/units.ts'
import type { WasteTypeTreatment } from '../../domain/waste-treatment.ts'
import type { TreatmentShifts } from './calculate-dechets-mode-de-traitement-reduction.ts'

// Source : élément neutre de la multiplication
const ONE: BigNumber = toBig('1')

// Source : élément neutre de l'addition : aucun déplacement du stockage vers l'incinération
const NO_SHIFT: Fraction = quantity<'Fraction'>('0')

function shiftToIncinerationOf({
  wasteType,
  shifts,
}: {
  wasteType: WasteTypeTreatment
  shifts: TreatmentShifts
}): Fraction {
  const bothFactorsKnown =
    wasteType.storageEmissionFactor !== undefined && wasteType.incinerationEmissionFactor !== undefined
  return bothFactorsKnown ? shifts.storageToIncineration : NO_SHIFT
}

function applyToWasteType({
  wasteType,
  shifts,
}: {
  wasteType: WasteTypeTreatment
  shifts: TreatmentShifts
}): WasteTypeTreatment {
  const storageToIncineration = shiftToIncinerationOf({ wasteType, shifts })
  const shareAfterIncineration = ONE.minus(storageToIncineration)
  const remainingStorageShare = shareAfterIncineration.minus(shifts.storageToMaterialRecovery)
  const remainingIncinerationShare = ONE.minus(shifts.incinerationToMaterialRecovery)
  const remainingStorageTonnes = wasteType.storageTonnes.times(remainingStorageShare)
  const remainingIncinerationTonnes = wasteType.incinerationTonnes.times(remainingIncinerationShare)
  const shiftedTonnes = wasteType.storageTonnes.times(storageToIncineration)
  const incinerationTonnes = remainingIncinerationTonnes.plus(shiftedTonnes)
  return {
    ...wasteType,
    storageTonnes: quantity<'Tonnes'>(remainingStorageTonnes.toFixed()),
    incinerationTonnes: quantity<'Tonnes'>(incinerationTonnes.toFixed()),
  }
}

function applyDechetsModeDeTraitement({
  wasteTypes,
  shifts,
}: {
  wasteTypes: readonly WasteTypeTreatment[]
  shifts: TreatmentShifts
}): readonly WasteTypeTreatment[] {
  return wasteTypes.map((wasteType) => applyToWasteType({ wasteType, shifts }))
}

export { applyDechetsModeDeTraitement }
