import type { Fraction, TonnesCo2ePerYear } from '../../domain/units.ts'
import { calculateWasteEmissionsReduction, type WasteTypeTreatment } from '../../domain/waste-treatment.ts'
import { applyDechetsSobriete } from './apply-dechets-sobriete.ts'

type WasteReductions = {
  readonly storage: Fraction
  readonly incineration: Fraction
}

function calculateDechetsSobrieteReduction({
  reductions,
  wasteTypes,
}: {
  reductions: WasteReductions
  wasteTypes: readonly WasteTypeTreatment[]
}): TonnesCo2ePerYear {
  const after = applyDechetsSobriete({ wasteTypes, reductions })
  return calculateWasteEmissionsReduction({ before: wasteTypes, after })
}

export { calculateDechetsSobrieteReduction }
export type { WasteReductions }
