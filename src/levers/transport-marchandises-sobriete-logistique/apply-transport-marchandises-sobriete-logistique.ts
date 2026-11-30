import type BigNumber from 'bignumber.js'
import { toBig } from '../../domain/big-number.ts'
import type { FreightState } from '../../domain/freight-transport.ts'
import { quantity, type Fraction } from '../../domain/units.ts'

// Source : élément neutre de la multiplication
const ONE: BigNumber = toBig('1')

function applyTransportMarchandisesSobrieteLogistique({
  state,
  roadFreightReduction,
}: {
  state: FreightState
  roadFreightReduction: Fraction
}): FreightState {
  const remainingShare = ONE.minus(roadFreightReduction)
  const roadTonneKilometres = state.roadTonneKilometres.times(remainingShare)
  return { ...state, roadTonneKilometres: quantity<'TonneKilometres'>(roadTonneKilometres.toFixed()) }
}

export { applyTransportMarchandisesSobrieteLogistique }
