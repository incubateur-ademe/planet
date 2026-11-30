import {
  calculatePassengerEmissionsReduction,
  createPassengerState,
  type PassengerFlows,
} from '../../domain/passenger-transport.ts'
import type { Fraction, KgCo2ePerPassengerKilometre, TonnesCo2ePerYear } from '../../domain/units.ts'
import {
  applyTransportPersonnesReportModal,
  type ReportModalFractions,
} from './apply-transport-personnes-report-modal.ts'

type ReportModalFlows = PassengerFlows

function calculateTransportPersonnesReportModalReduction({
  fractions,
  railShare,
  railEmissionFactor,
  flows,
}: {
  fractions: ReportModalFractions
  railShare: Fraction
  railEmissionFactor: KgCo2ePerPassengerKilometre
  flows: ReportModalFlows
}): TonnesCo2ePerYear {
  const before = createPassengerState({ flows, railShare, railEmissionFactor })
  const after = applyTransportPersonnesReportModal({ state: before, fractions })
  return calculatePassengerEmissionsReduction({ before, after })
}

export { calculateTransportPersonnesReportModalReduction }
export type { ReportModalFlows, ReportModalFractions }
