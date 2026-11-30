import { calculateFreightEmissionsReduction, type FreightState } from '../../domain/freight-transport.ts'
import type { Fraction, TonnesCo2ePerYear } from '../../domain/units.ts'
import { applyTransportMarchandisesElectrification } from './apply-transport-marchandises-electrification.ts'

function calculateTransportMarchandisesElectrificationReduction({
  state,
  requestedElectrifiedShare,
}: {
  state: FreightState
  requestedElectrifiedShare: Fraction
}): TonnesCo2ePerYear {
  const after = applyTransportMarchandisesElectrification({ state, requestedElectrifiedShare })
  return calculateFreightEmissionsReduction({ before: state, after })
}

export { calculateTransportMarchandisesElectrificationReduction }
