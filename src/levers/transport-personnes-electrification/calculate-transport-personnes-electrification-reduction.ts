import {
  calculatePassengerEmissionsReduction,
  createPassengerState,
  type PassengerFlows,
  type PassengerThermalFleet,
} from '../../domain/passenger-transport.ts'
import type { Fraction, TonnesCo2ePerYear } from '../../domain/units.ts'
import {
  applyTransportPersonnesElectrification,
  type ElectrificationFractions,
} from './apply-transport-personnes-electrification.ts'

type TransportFlows = Pick<PassengerFlows, 'carWeeklyPassengerKm' | 'publicTransportWeeklyPassengerKm'>

function calculateTransportPersonnesElectrificationReduction({
  fractions,
  railShare,
  transportFlows,
  thermalFleet,
}: {
  fractions: ElectrificationFractions
  railShare: Fraction
  transportFlows: TransportFlows
  thermalFleet: PassengerThermalFleet
}): TonnesCo2ePerYear {
  const flows = {
    ...transportFlows,
    carEmissionFactor: thermalFleet.carThermalEmissionFactor,
    busEmissionFactor: thermalFleet.busThermalEmissionFactor,
  }
  const before = createPassengerState({ flows, railShare, thermalFleet })
  const after = applyTransportPersonnesElectrification({ state: before, fractions })
  return calculatePassengerEmissionsReduction({ before, after })
}

export { calculateTransportPersonnesElectrificationReduction }
export type { ElectrificationFractions, TransportFlows }
