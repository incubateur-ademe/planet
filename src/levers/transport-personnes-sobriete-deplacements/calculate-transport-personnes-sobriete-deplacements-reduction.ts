import {
  calculatePassengerEmissionsReduction,
  createPassengerState,
  type PassengerFlows,
} from '../../domain/passenger-transport.ts'
import type { Fraction, KgCo2ePerPassengerKilometre, TonnesCo2ePerYear } from '../../domain/units.ts'
import { applyTransportPersonnesSobrieteDeplacements } from './apply-transport-personnes-sobriete-deplacements.ts'

type SobrieteFlows = PassengerFlows

function calculateTransportPersonnesSobrieteDeplacementsReduction({
  distanceReduction,
  railShare,
  railEmissionFactor,
  flows,
}: {
  distanceReduction: Fraction
  railShare: Fraction
  railEmissionFactor: KgCo2ePerPassengerKilometre
  flows: SobrieteFlows
}): TonnesCo2ePerYear {
  const before = createPassengerState({ flows, railShare, railEmissionFactor })
  const after = applyTransportPersonnesSobrieteDeplacements({ state: before, distanceReduction })
  return calculatePassengerEmissionsReduction({ before, after })
}

export { calculateTransportPersonnesSobrieteDeplacementsReduction }
export type { SobrieteFlows }
