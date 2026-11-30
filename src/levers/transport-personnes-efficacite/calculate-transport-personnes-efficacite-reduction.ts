import {
  calculatePassengerEmissionsReduction,
  createPassengerState,
  type PassengerFlows,
} from '../../domain/passenger-transport.ts'
import type { Fraction, TonnesCo2ePerYear } from '../../domain/units.ts'
import {
  applyTransportPersonnesEfficacite,
  type EfficiencyFractions,
} from './apply-transport-personnes-efficacite.ts'

type TransportFlows = PassengerFlows

function calculateTransportPersonnesEfficaciteReduction({
  fractions,
  railShare,
  transportInputs,
}: {
  fractions: EfficiencyFractions
  railShare: Fraction
  transportInputs: TransportFlows
}): TonnesCo2ePerYear {
  const before = createPassengerState({ flows: transportInputs, railShare })
  const after = applyTransportPersonnesEfficacite({ state: before, fractions })
  return calculatePassengerEmissionsReduction({ before, after })
}

export { calculateTransportPersonnesEfficaciteReduction }
export type { EfficiencyFractions }
