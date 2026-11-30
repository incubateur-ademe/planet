import type BigNumber from 'bignumber.js'
import { toBig } from '../../domain/big-number.ts'
import { quantity, type Fraction, type Tonnes } from '../../domain/units.ts'
import type { WasteTypeTreatment } from '../../domain/waste-treatment.ts'
import type { WasteReductions } from './calculate-dechets-sobriete-reduction.ts'

// Source : élément neutre de la multiplication
const ONE: BigNumber = toBig('1')

function reduceTonnes({ tonnes, reduction }: { tonnes: Tonnes; reduction: Fraction }): Tonnes {
  const remainingShare = ONE.minus(reduction)
  return quantity<'Tonnes'>(tonnes.times(remainingShare).toFixed())
}

function applyToWasteType({
  wasteType,
  reductions,
}: {
  wasteType: WasteTypeTreatment
  reductions: WasteReductions
}): WasteTypeTreatment {
  return {
    ...wasteType,
    storageTonnes: reduceTonnes({ tonnes: wasteType.storageTonnes, reduction: reductions.storage }),
    incinerationTonnes: reduceTonnes({
      tonnes: wasteType.incinerationTonnes,
      reduction: reductions.incineration,
    }),
  }
}

function applyDechetsSobriete({
  wasteTypes,
  reductions,
}: {
  wasteTypes: readonly WasteTypeTreatment[]
  reductions: WasteReductions
}): readonly WasteTypeTreatment[] {
  return wasteTypes.map((wasteType) => applyToWasteType({ wasteType, reductions }))
}

export { applyDechetsSobriete }
