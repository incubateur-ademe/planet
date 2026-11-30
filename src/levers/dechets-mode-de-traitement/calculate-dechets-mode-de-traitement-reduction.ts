import type { Fraction, TonnesCo2ePerYear } from '../../domain/units.ts'
import { calculateWasteEmissionsReduction, type WasteTypeTreatment } from '../../domain/waste-treatment.ts'
import { applyDechetsModeDeTraitement } from './apply-dechets-mode-de-traitement.ts'

type TreatmentShifts = {
  readonly storageToIncineration: Fraction
  readonly storageToMaterialRecovery: Fraction
  readonly incinerationToMaterialRecovery: Fraction
}

function calculateDechetsModeDeTraitementReduction({
  shifts,
  wasteTypes,
}: {
  shifts: TreatmentShifts
  wasteTypes: readonly WasteTypeTreatment[]
}): TonnesCo2ePerYear {
  const after = applyDechetsModeDeTraitement({ wasteTypes, shifts })
  return calculateWasteEmissionsReduction({ before: wasteTypes, after })
}

export { calculateDechetsModeDeTraitementReduction }
export type { TreatmentShifts }
