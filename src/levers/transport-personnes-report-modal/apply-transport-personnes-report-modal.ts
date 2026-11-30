import type BigNumber from 'bignumber.js'
import { toBig } from '../../domain/big-number.ts'
import type { PassengerState } from '../../domain/passenger-transport.ts'
import { quantity, type Fraction } from '../../domain/units.ts'

type ReportModalFractions = {
  readonly carToPublicTransport: Fraction
  readonly carToActiveModes: Fraction
  readonly publicTransportToActiveModes: Fraction
}

// Source : élément neutre de la multiplication
const ONE: BigNumber = toBig('1')

function applyTransportPersonnesReportModal({
  state,
  fractions,
}: {
  state: PassengerState
  fractions: ReportModalFractions
}): PassengerState {
  const carShift = fractions.carToPublicTransport.plus(fractions.carToActiveModes)
  const carRemainingShare = ONE.minus(carShift)
  const publicTransportRemainingShare = ONE.minus(fractions.publicTransportToActiveModes)
  const carWeeklyPassengerKm = state.carWeeklyPassengerKm.times(carRemainingShare)
  const keptPublicTransportPassengerKm = state.publicTransportWeeklyPassengerKm.times(
    publicTransportRemainingShare,
  )
  const shiftedCarPassengerKm = state.carWeeklyPassengerKm.times(fractions.carToPublicTransport)
  const publicTransportWeeklyPassengerKm = keptPublicTransportPassengerKm.plus(shiftedCarPassengerKm)
  return {
    ...state,
    carWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>(carWeeklyPassengerKm.toFixed()),
    publicTransportWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>(
      publicTransportWeeklyPassengerKm.toFixed(),
    ),
  }
}

export { applyTransportPersonnesReportModal }
export type { ReportModalFractions }
