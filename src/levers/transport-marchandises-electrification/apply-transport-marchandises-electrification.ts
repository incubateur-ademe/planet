import type { FreightState } from '../../domain/freight-transport.ts'
import { calculateThermalShare } from '../../domain/heavy-vehicle-emission-factor.ts'
import { quantity, type Fraction } from '../../domain/units.ts'

function calculateElectrifiedShare({
  requested,
  zeroEmissionShare,
}: {
  requested: Fraction
  zeroEmissionShare: Fraction
}): Fraction {
  const thermalShare = calculateThermalShare(zeroEmissionShare)
  return requested.isGreaterThan(thermalShare) ? thermalShare : requested
}

function applyTransportMarchandisesElectrification({
  state,
  requestedElectrifiedShare,
}: {
  state: FreightState
  requestedElectrifiedShare: Fraction
}): FreightState {
  const electrifiedShare = calculateElectrifiedShare({
    requested: requestedElectrifiedShare,
    zeroEmissionShare: state.zeroEmissionShare,
  })
  const zeroEmissionShare = state.zeroEmissionShare.plus(electrifiedShare)
  return { ...state, zeroEmissionShare: quantity<'Fraction'>(zeroEmissionShare.toFixed()) }
}

export { applyTransportMarchandisesElectrification, calculateElectrifiedShare }
