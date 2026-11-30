import { calculateFreightEmissionsReduction, type FreightState } from '../../domain/freight-transport.ts'
import type { Fraction, TonneKilometres, TonnesCo2ePerYear } from '../../domain/units.ts'
import { applyTransportMarchandisesReportModal } from './apply-transport-marchandises-report-modal.ts'

function calculateTransportMarchandisesReportModalReduction({
  state,
  roadToRail,
  roadToWaterway,
  cyclologisticTonneKilometres,
}: {
  state: FreightState
  roadToRail: Fraction
  roadToWaterway: Fraction
  cyclologisticTonneKilometres: TonneKilometres
}): TonnesCo2ePerYear {
  const after = applyTransportMarchandisesReportModal({
    state,
    roadToRail,
    roadToWaterway,
    cyclologisticTonneKilometres,
  })
  return calculateFreightEmissionsReduction({ before: state, after })
}

export { calculateTransportMarchandisesReportModalReduction }
