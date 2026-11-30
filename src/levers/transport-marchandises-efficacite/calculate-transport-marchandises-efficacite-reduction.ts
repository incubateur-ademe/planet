import { calculateFreightEmissionsReduction, type FreightState } from '../../domain/freight-transport.ts'
import type { Fraction, RelativeChange, TonnesCo2ePerYear } from '../../domain/units.ts'
import { applyTransportMarchandisesEfficacite } from './apply-transport-marchandises-efficacite.ts'

function calculateTransportMarchandisesEfficaciteReduction({
  state,
  ecodrivingApplication,
  loadFactorIncrease,
}: {
  state: FreightState
  ecodrivingApplication: Fraction
  loadFactorIncrease: RelativeChange
}): TonnesCo2ePerYear {
  const after = applyTransportMarchandisesEfficacite({
    state,
    ecodrivingApplication,
    loadFactorIncrease,
  })
  return calculateFreightEmissionsReduction({ before: state, after })
}

export { calculateTransportMarchandisesEfficaciteReduction }
