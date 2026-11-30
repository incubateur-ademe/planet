import type { PassengerState } from '../../domain/passenger-transport.ts'
import {
  quantity,
  type Fraction,
  type KgCo2ePerPassengerKilometre,
} from '../../domain/units.ts'
import type { ThermalFleet } from './data/thermal-fleet.ts'

type ElectrificationFractions = {
  readonly carElectrification: Fraction
  readonly busElectrification: Fraction
}

function calculateElectrifiedShare({
  requested,
  thermalShare,
}: {
  requested: Fraction
  thermalShare: Fraction
}): Fraction {
  return requested.isGreaterThan(thermalShare) ? thermalShare : requested
}

function calculateElectrifiedCarShare({
  fractions,
  thermalFleet,
}: {
  fractions: ElectrificationFractions
  thermalFleet: Pick<ThermalFleet, 'carThermalFleetShare'>
}): Fraction {
  return calculateElectrifiedShare({
    requested: fractions.carElectrification,
    thermalShare: thermalFleet.carThermalFleetShare,
  })
}

function calculateElectrifiedBusShare({
  fractions,
  thermalFleet,
}: {
  fractions: ElectrificationFractions
  thermalFleet: Pick<ThermalFleet, 'busThermalFleetShare'>
}): Fraction {
  return calculateElectrifiedShare({
    requested: fractions.busElectrification,
    thermalShare: thermalFleet.busThermalFleetShare,
  })
}

function electrifyEmissionFactor({
  emissionFactor,
  thermalEmissionFactor,
  electricEmissionFactor,
  electrifiedShare,
}: {
  emissionFactor: KgCo2ePerPassengerKilometre
  thermalEmissionFactor: KgCo2ePerPassengerKilometre
  electricEmissionFactor: KgCo2ePerPassengerKilometre
  electrifiedShare: Fraction
}): KgCo2ePerPassengerKilometre {
  const emissionFactorGain = thermalEmissionFactor.minus(electricEmissionFactor)
  const averageGain = electrifiedShare.times(emissionFactorGain)
  return quantity<'KgCo2ePerPassengerKilometre'>(emissionFactor.minus(averageGain).toFixed())
}

function applyTransportPersonnesElectrification({
  state,
  fractions,
}: {
  state: PassengerState
  fractions: ElectrificationFractions
}): PassengerState {
  const carElectrifiedShare = calculateElectrifiedCarShare({ fractions, thermalFleet: state })
  const busElectrifiedShare = calculateElectrifiedBusShare({ fractions, thermalFleet: state })
  return {
    ...state,
    carEmissionFactor: electrifyEmissionFactor({
      emissionFactor: state.carEmissionFactor,
      thermalEmissionFactor: state.carThermalEmissionFactor,
      electricEmissionFactor: state.carElectricEmissionFactor,
      electrifiedShare: carElectrifiedShare,
    }),
    busEmissionFactor: electrifyEmissionFactor({
      emissionFactor: state.busEmissionFactor,
      thermalEmissionFactor: state.busThermalEmissionFactor,
      electricEmissionFactor: state.busElectricEmissionFactor,
      electrifiedShare: busElectrifiedShare,
    }),
    carThermalFleetShare: quantity<'Fraction'>(state.carThermalFleetShare.minus(carElectrifiedShare).toFixed()),
    busThermalFleetShare: quantity<'Fraction'>(state.busThermalFleetShare.minus(busElectrifiedShare).toFixed()),
  }
}

export {
  applyTransportPersonnesElectrification,
  calculateElectrifiedBusShare,
  calculateElectrifiedCarShare,
}
export type { ElectrificationFractions }
