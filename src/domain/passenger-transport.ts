import type BigNumber from 'bignumber.js'
import { sum, toBig } from './big-number.ts'
import {
  ELECTRIC_BUS_EMISSION_FACTOR,
  ELECTRIC_CAR_EMISSION_FACTOR,
} from './emission-factors.ts'
import { KILOGRAMS_PER_TONNE } from './mass-conversions.ts'
import { WEEKS_PER_YEAR } from './transport-conversions.ts'
import {
  quantity,
  type Fraction,
  type KgCo2ePerPassengerKilometre,
  type KgCo2ePerVehicleKilometre,
  type PassengerKilometresPerWeek,
  type TonnesCo2ePerYear,
} from './units.ts'
import {
  calculateBusEmissionFactorPerPassengerKm,
  calculateCarEmissionFactorPerPassengerKm,
} from './vehicle-occupancy.ts'

type PassengerState = {
  readonly carWeeklyPassengerKm: PassengerKilometresPerWeek
  readonly publicTransportWeeklyPassengerKm: PassengerKilometresPerWeek
  readonly carEmissionFactor: KgCo2ePerPassengerKilometre
  readonly busEmissionFactor: KgCo2ePerPassengerKilometre
  readonly carThermalEmissionFactor: KgCo2ePerPassengerKilometre
  readonly busThermalEmissionFactor: KgCo2ePerPassengerKilometre
  readonly carElectricEmissionFactor: KgCo2ePerPassengerKilometre
  readonly busElectricEmissionFactor: KgCo2ePerPassengerKilometre
  readonly carThermalFleetShare: Fraction
  readonly busThermalFleetShare: Fraction
  readonly railShare: Fraction
  readonly railEmissionFactor: KgCo2ePerPassengerKilometre
}

type PassengerFlows = {
  readonly carWeeklyPassengerKm: PassengerKilometresPerWeek
  readonly publicTransportWeeklyPassengerKm: PassengerKilometresPerWeek
  readonly carEmissionFactor: KgCo2ePerVehicleKilometre
  readonly busEmissionFactor: KgCo2ePerVehicleKilometre
}

type PassengerThermalFleet = {
  readonly carThermalEmissionFactor: KgCo2ePerVehicleKilometre
  readonly busThermalEmissionFactor: KgCo2ePerVehicleKilometre
  readonly carThermalFleetShare: Fraction
  readonly busThermalFleetShare: Fraction
}

// Source : choix de conception, non validé : un levier qui ignore le ferroviaire (efficacité, électrification) n'en lit pas le facteur ; il vaut zéro, ce qui n'a pas d'effet sur sa réduction puisque le ferroviaire est le même avant et après
const NO_RAIL_EMISSION_FACTOR: KgCo2ePerPassengerKilometre = quantity<'KgCo2ePerPassengerKilometre'>('0')

// Source : choix de conception, non validé : un levier qui ignore le détail du parc (sobriété, report modal, efficacité) n'en lit pas les facteurs thermiques ; le parc est supposé entièrement thermique au facteur moyen, ce qui n'a pas d'effet sur sa réduction
const FULLY_THERMAL_FLEET_SHARE: Fraction = quantity<'Fraction'>('1')

// Source : élément neutre de la multiplication
const ONE: BigNumber = toBig('1')

function toCarPassengerKmFactor(factor: KgCo2ePerVehicleKilometre): KgCo2ePerPassengerKilometre {
  return quantity<'KgCo2ePerPassengerKilometre'>(calculateCarEmissionFactorPerPassengerKm(factor).toFixed())
}

function toBusPassengerKmFactor(factor: KgCo2ePerVehicleKilometre): KgCo2ePerPassengerKilometre {
  return quantity<'KgCo2ePerPassengerKilometre'>(calculateBusEmissionFactorPerPassengerKm(factor).toFixed())
}

function createPassengerState({
  flows,
  railShare,
  railEmissionFactor = NO_RAIL_EMISSION_FACTOR,
  thermalFleet,
}: {
  flows: PassengerFlows
  railShare: Fraction
  railEmissionFactor?: KgCo2ePerPassengerKilometre
  thermalFleet?: PassengerThermalFleet
}): PassengerState {
  const fleet: PassengerThermalFleet = thermalFleet ?? {
    carThermalEmissionFactor: flows.carEmissionFactor,
    busThermalEmissionFactor: flows.busEmissionFactor,
    carThermalFleetShare: FULLY_THERMAL_FLEET_SHARE,
    busThermalFleetShare: FULLY_THERMAL_FLEET_SHARE,
  }
  return {
    carWeeklyPassengerKm: flows.carWeeklyPassengerKm,
    publicTransportWeeklyPassengerKm: flows.publicTransportWeeklyPassengerKm,
    carEmissionFactor: toCarPassengerKmFactor(flows.carEmissionFactor),
    busEmissionFactor: toBusPassengerKmFactor(flows.busEmissionFactor),
    carThermalEmissionFactor: toCarPassengerKmFactor(fleet.carThermalEmissionFactor),
    busThermalEmissionFactor: toBusPassengerKmFactor(fleet.busThermalEmissionFactor),
    carElectricEmissionFactor: toCarPassengerKmFactor(ELECTRIC_CAR_EMISSION_FACTOR),
    busElectricEmissionFactor: toBusPassengerKmFactor(ELECTRIC_BUS_EMISSION_FACTOR),
    carThermalFleetShare: fleet.carThermalFleetShare,
    busThermalFleetShare: fleet.busThermalFleetShare,
    railShare,
    railEmissionFactor,
  }
}

function calculatePassengerEmissionsKg(state: PassengerState): BigNumber {
  const roadShare = ONE.minus(state.railShare)
  const railContribution = state.railShare.times(state.railEmissionFactor)
  const roadContribution = roadShare.times(state.busEmissionFactor)
  const publicTransportEmissionFactor = railContribution.plus(roadContribution)
  const carWeeklyEmissions = state.carWeeklyPassengerKm.times(state.carEmissionFactor)
  const publicTransportWeeklyEmissions = state.publicTransportWeeklyPassengerKm.times(
    publicTransportEmissionFactor,
  )
  const weeklyEmissionsKg = sum([carWeeklyEmissions, publicTransportWeeklyEmissions])
  return weeklyEmissionsKg.times(WEEKS_PER_YEAR)
}

function calculatePassengerEmissions(state: PassengerState): TonnesCo2ePerYear {
  const emissionsKg = calculatePassengerEmissionsKg(state)
  return quantity<'TonnesCo2ePerYear'>(emissionsKg.dividedBy(KILOGRAMS_PER_TONNE).toFixed())
}

function calculatePassengerEmissionsReduction({
  before,
  after,
}: {
  before: PassengerState
  after: PassengerState
}): TonnesCo2ePerYear {
  const emissionsBeforeKg = calculatePassengerEmissionsKg(before)
  const emissionsAfterKg = calculatePassengerEmissionsKg(after)
  const reductionKg = emissionsBeforeKg.minus(emissionsAfterKg)
  return quantity<'TonnesCo2ePerYear'>(reductionKg.dividedBy(KILOGRAMS_PER_TONNE).toFixed())
}

function scalePassengerTransport({
  state,
  factor,
}: {
  state: PassengerState
  factor: BigNumber
}): PassengerState {
  const carWeeklyPassengerKm = state.carWeeklyPassengerKm.times(factor)
  const publicTransportWeeklyPassengerKm = state.publicTransportWeeklyPassengerKm.times(factor)
  return {
    ...state,
    carWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>(carWeeklyPassengerKm.toFixed()),
    publicTransportWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>(
      publicTransportWeeklyPassengerKm.toFixed(),
    ),
  }
}

export {
  calculatePassengerEmissions,
  calculatePassengerEmissionsReduction,
  createPassengerState,
  scalePassengerTransport,
}
export type { PassengerFlows, PassengerState, PassengerThermalFleet }
