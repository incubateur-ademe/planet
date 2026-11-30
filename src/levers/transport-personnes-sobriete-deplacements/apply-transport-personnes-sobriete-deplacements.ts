import type BigNumber from 'bignumber.js'
import { toBig } from '../../domain/big-number.ts'
import type { PassengerState } from '../../domain/passenger-transport.ts'
import { quantity, type Fraction } from '../../domain/units.ts'

// Source : élément neutre de la multiplication
const ONE: BigNumber = toBig('1')

function applyTransportPersonnesSobrieteDeplacements({
  state,
  distanceReduction,
}: {
  state: PassengerState
  distanceReduction: Fraction
}): PassengerState {
  const remainingShare = ONE.minus(distanceReduction)
  const carWeeklyPassengerKm = state.carWeeklyPassengerKm.times(remainingShare)
  const publicTransportWeeklyPassengerKm = state.publicTransportWeeklyPassengerKm.times(remainingShare)
  return {
    ...state,
    carWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>(carWeeklyPassengerKm.toFixed()),
    publicTransportWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>(
      publicTransportWeeklyPassengerKm.toFixed(),
    ),
  }
}

export { applyTransportPersonnesSobrieteDeplacements }
