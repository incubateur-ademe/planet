import { calculateFreightEmissionsReduction, type FreightState } from '../../domain/freight-transport.ts'
import type { Fraction, TonnesCo2ePerYear } from '../../domain/units.ts'
import { applyTransportMarchandisesSobrieteLogistique } from './apply-transport-marchandises-sobriete-logistique.ts'

function calculateTransportMarchandisesSobrieteLogistiqueReduction({
  state,
  roadFreightReduction,
}: {
  state: FreightState
  roadFreightReduction: Fraction
}): TonnesCo2ePerYear {
  const after = applyTransportMarchandisesSobrieteLogistique({ state, roadFreightReduction })
  return calculateFreightEmissionsReduction({ before: state, after })
}

export { calculateTransportMarchandisesSobrieteLogistiqueReduction }
