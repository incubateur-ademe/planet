import type BigNumber from 'bignumber.js'
import { toBig } from '../../domain/big-number.ts'
import {
  RESIDENTIAL_VECTORS,
  withConsumption,
  type ResidentialState,
  type ResidentialVector,
} from '../../domain/residential-energy.ts'
import { quantity, type Fraction, type MegawattHours } from '../../domain/units.ts'

type SobrietyFractions = {
  readonly households: Fraction
  readonly consumptionReduction: Fraction
}

// Source : élément neutre de la multiplication
const ONE: BigNumber = toBig('1')

function applyResidentielSobriete({
  state,
  sobrietyFractions,
}: {
  state: ResidentialState
  sobrietyFractions: SobrietyFractions
}): ResidentialState {
  const reductionShare = sobrietyFractions.households.times(sobrietyFractions.consumptionReduction)
  const remainingShare = ONE.minus(reductionShare)
  const consumption = Object.fromEntries(
    RESIDENTIAL_VECTORS.map((vector) => [
      vector,
      quantity<'MegawattHours'>(state.consumption[vector].times(remainingShare).toFixed()),
    ]),
  ) as Record<ResidentialVector, MegawattHours>
  return withConsumption({ state, consumption })
}

export { applyResidentielSobriete }
export type { SobrietyFractions }
