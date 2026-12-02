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
  readonly busThermalGasShare: Fraction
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

// Source : choix de conception, non validé : sans part de gaz lue, le parc thermique est supposé sans gaz ; les leviers ne distinguent pas le gaz, ce qui n'a pas d'effet sur leur réduction, et les voitures au gaz n'ont pas de série de consommation SNBC3 dans le paquet
const NO_GAS_SHARE: Fraction = quantity<'Fraction'>('0')

// Source : élément neutre de la multiplication
const ONE: BigNumber = toBig('1')

// Source : choix de conception, non validé : un facteur moyen nul ne baisse pas avec la consommation
const NO_REDUCTION: BigNumber = toBig('0')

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
  busThermalGasShare = NO_GAS_SHARE,
}: {
  flows: PassengerFlows
  railShare: Fraction
  railEmissionFactor?: KgCo2ePerPassengerKilometre
  thermalFleet?: PassengerThermalFleet
  busThermalGasShare?: Fraction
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
    busThermalGasShare,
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

type CommuteFlowShares = {
  readonly residentsWorkingLocally: BigNumber
  readonly residentsWorkingElsewhere: BigNumber
  readonly nonResidentWorkers: BigNumber
}

type PassengerEvolution = {
  readonly carThermalConsumptionReduction: BigNumber
  readonly carElectricConsumptionReduction: BigNumber
  readonly busThermalConsumptionReduction: BigNumber
  readonly busElectricConsumptionReduction: BigNumber
  readonly busGasConsumptionReduction: BigNumber
  readonly carBiofuelReduction: BigNumber
  readonly busBiofuelReduction: BigNumber
  readonly electricityFactorReduction: BigNumber
}

function calculateCommuteGrowthFactor({
  populationFactor,
  employmentFactor,
  shares,
}: {
  populationFactor: BigNumber
  employmentFactor: BigNumber
  shares: CommuteFlowShares
}): BigNumber {
  const employmentGrowth = employmentFactor.minus(ONE)
  const localResidentsGrowth = populationFactor.plus(employmentGrowth)
  const localResidents = shares.residentsWorkingLocally.times(localResidentsGrowth)
  const outgoingResidents = shares.residentsWorkingElsewhere.times(populationFactor)
  const incomingWorkers = shares.nonResidentWorkers.times(employmentFactor)
  return sum([localResidents, outgoingResidents, incomingWorkers])
}

function evolveFactors({
  average,
  thermal,
  electric,
  thermalShare,
  gasShare,
  thermalConsumptionReduction,
  gasConsumptionReduction,
  electricConsumptionReduction,
  biofuelReduction,
  electricityFactorReduction,
}: {
  average: KgCo2ePerPassengerKilometre
  thermal: KgCo2ePerPassengerKilometre
  electric: KgCo2ePerPassengerKilometre
  thermalShare: Fraction
  gasShare: Fraction
  thermalConsumptionReduction: BigNumber
  gasConsumptionReduction: BigNumber
  electricConsumptionReduction: BigNumber
  biofuelReduction: BigNumber
  electricityFactorReduction: BigNumber
}) {
  const electricShare = ONE.minus(thermalShare)
  const liquidShare = ONE.minus(gasShare)
  const liquidThermal = thermal.times(liquidShare)
  const gasThermal = thermal.times(gasShare)
  const remainingLiquidConsumption = ONE.minus(thermalConsumptionReduction)
  const remainingGasConsumption = ONE.minus(gasConsumptionReduction)
  const remainingElectricConsumption = ONE.minus(electricConsumptionReduction)
  const liquidAfterConsumption = liquidThermal.times(remainingLiquidConsumption)
  const gasAfterConsumption = gasThermal.times(remainingGasConsumption)
  const thermalAfterConsumption = liquidAfterConsumption.plus(gasAfterConsumption)
  const electricAfterConsumption = electric.times(remainingElectricConsumption)
  const thermalWeighted = thermal.times(thermalShare)
  const electricWeighted = electric.times(electricShare)
  const thermalAfterConsumptionWeighted = thermalAfterConsumption.times(thermalShare)
  const thermalConsumptionGain = thermalWeighted.minus(thermalAfterConsumptionWeighted)
  const electricConsumptionGain = electricWeighted.times(electricConsumptionReduction)
  const modelledAverage = thermalWeighted.plus(electricWeighted)
  const consumptionGain = thermalConsumptionGain.plus(electricConsumptionGain)
  const weightedConsumptionReduction = modelledAverage.isZero() ? NO_REDUCTION : consumptionGain.dividedBy(modelledAverage)
  const remainingAverageShare = ONE.minus(weightedConsumptionReduction)
  const averageAfterConsumption = average.times(remainingAverageShare)
  const electricShareOfFactor = electricAfterConsumption.times(electricShare)
  const electricityGain = electricShareOfFactor.times(electricityFactorReduction)
  const liquidShareOfFactor = liquidAfterConsumption.times(thermalShare)
  const biofuelGain = liquidShareOfFactor.times(biofuelReduction)
  const remainingThermal = ONE.minus(biofuelReduction)
  const remainingElectricity = ONE.minus(electricityFactorReduction)
  const averageAfterElectricity = averageAfterConsumption.minus(electricityGain)
  const liquidAfterBiofuels = liquidAfterConsumption.times(remainingThermal)
  const thermalAfterBiofuels = liquidAfterBiofuels.plus(gasAfterConsumption)
  const electricAfterMix = electricAfterConsumption.times(remainingElectricity)
  return {
    average: quantity<'KgCo2ePerPassengerKilometre'>(averageAfterElectricity.minus(biofuelGain).toFixed()),
    thermal: quantity<'KgCo2ePerPassengerKilometre'>(thermalAfterBiofuels.toFixed()),
    electric: quantity<'KgCo2ePerPassengerKilometre'>(electricAfterMix.toFixed()),
  }
}

function evolvePassengerState({
  state,
  evolution,
}: {
  state: PassengerState
  evolution: PassengerEvolution
}): PassengerState {
  const car = evolveFactors({
    average: state.carEmissionFactor,
    thermal: state.carThermalEmissionFactor,
    electric: state.carElectricEmissionFactor,
    thermalShare: state.carThermalFleetShare,
    gasShare: NO_GAS_SHARE,
    thermalConsumptionReduction: evolution.carThermalConsumptionReduction,
    gasConsumptionReduction: NO_REDUCTION,
    electricConsumptionReduction: evolution.carElectricConsumptionReduction,
    biofuelReduction: evolution.carBiofuelReduction,
    electricityFactorReduction: evolution.electricityFactorReduction,
  })
  const bus = evolveFactors({
    average: state.busEmissionFactor,
    thermal: state.busThermalEmissionFactor,
    electric: state.busElectricEmissionFactor,
    thermalShare: state.busThermalFleetShare,
    gasShare: state.busThermalGasShare,
    thermalConsumptionReduction: evolution.busThermalConsumptionReduction,
    gasConsumptionReduction: evolution.busGasConsumptionReduction,
    electricConsumptionReduction: evolution.busElectricConsumptionReduction,
    biofuelReduction: evolution.busBiofuelReduction,
    electricityFactorReduction: evolution.electricityFactorReduction,
  })
  return {
    ...state,
    carEmissionFactor: car.average,
    carThermalEmissionFactor: car.thermal,
    carElectricEmissionFactor: car.electric,
    busEmissionFactor: bus.average,
    busThermalEmissionFactor: bus.thermal,
    busElectricEmissionFactor: bus.electric,
  }
}

function calculateEmissionFactorRatio({ before, after }: { before: BigNumber; after: BigNumber }): BigNumber {
  if (before.isZero()) return ONE
  return after.dividedBy(before)
}

export {
  calculateEmissionFactorRatio,
  calculateCommuteGrowthFactor,
  evolvePassengerState,
  calculatePassengerEmissions,
  calculatePassengerEmissionsReduction,
  createPassengerState,
  scalePassengerTransport,
}
export type { CommuteFlowShares, PassengerEvolution, PassengerFlows, PassengerState, PassengerThermalFleet }
