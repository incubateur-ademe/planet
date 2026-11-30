import type BigNumber from 'bignumber.js'
import { sum } from './big-number.ts'
import {
  RAIL_FREIGHT_EMISSION_FACTOR,
  WATERWAY_FREIGHT_EMISSION_FACTOR,
} from './freight-mode-emission-factors.ts'
import {
  calculateThermalShare,
  ELECTRIC_HEAVY_VEHICLE_EMISSION_FACTOR,
  type HeavyVehicleEmissionFactors,
} from './heavy-vehicle-emission-factor.ts'
import { KILOGRAMS_PER_TONNE } from './mass-conversions.ts'
import {
  quantity,
  type Fraction,
  type KgCo2ePerTonneKilometre,
  type TonneKilometres,
  type TonnesCo2ePerYear,
} from './units.ts'

type FreightState = {
  readonly roadTonneKilometres: TonneKilometres
  readonly railTonneKilometres: TonneKilometres
  readonly waterwayTonneKilometres: TonneKilometres
  readonly thermalEmissionFactor: KgCo2ePerTonneKilometre
  readonly electricEmissionFactor: KgCo2ePerTonneKilometre
  readonly zeroEmissionShare: Fraction
  readonly railEmissionFactor: KgCo2ePerTonneKilometre
  readonly waterwayEmissionFactor: KgCo2ePerTonneKilometre
}

// Source : documentation fonctionnelle PlanET (juin 2026), 7.3.6 : le secteur se concentre sur le transport routier ; le ferroviaire et le fluvial n'apparaissent qu'avec le report modal
const NO_TONNE_KILOMETRES: TonneKilometres = quantity<'TonneKilometres'>('0')

function createFreightState({
  tonneKilometres,
  emissionFactors,
}: {
  tonneKilometres: TonneKilometres
  emissionFactors: HeavyVehicleEmissionFactors
}): FreightState {
  return {
    roadTonneKilometres: tonneKilometres,
    railTonneKilometres: NO_TONNE_KILOMETRES,
    waterwayTonneKilometres: NO_TONNE_KILOMETRES,
    thermalEmissionFactor: emissionFactors.thermal,
    electricEmissionFactor: ELECTRIC_HEAVY_VEHICLE_EMISSION_FACTOR,
    zeroEmissionShare: emissionFactors.zeroEmissionShare,
    railEmissionFactor: RAIL_FREIGHT_EMISSION_FACTOR,
    waterwayEmissionFactor: WATERWAY_FREIGHT_EMISSION_FACTOR,
  }
}

function calculateRoadEmissionFactor(state: FreightState): KgCo2ePerTonneKilometre {
  const thermalShare = calculateThermalShare(state.zeroEmissionShare)
  const thermalContribution = thermalShare.times(state.thermalEmissionFactor)
  const electricContribution = state.zeroEmissionShare.times(state.electricEmissionFactor)
  return quantity<'KgCo2ePerTonneKilometre'>(thermalContribution.plus(electricContribution).toFixed())
}

function calculateFreightEmissionsKg(state: FreightState): BigNumber {
  const roadKg = state.roadTonneKilometres.times(calculateRoadEmissionFactor(state))
  const railKg = state.railTonneKilometres.times(state.railEmissionFactor)
  const waterwayKg = state.waterwayTonneKilometres.times(state.waterwayEmissionFactor)
  return sum([roadKg, railKg, waterwayKg])
}

function calculateFreightEmissions(state: FreightState): TonnesCo2ePerYear {
  const emissionsKg = calculateFreightEmissionsKg(state)
  return quantity<'TonnesCo2ePerYear'>(emissionsKg.dividedBy(KILOGRAMS_PER_TONNE).toFixed())
}

function calculateFreightEmissionsReduction({
  before,
  after,
}: {
  before: FreightState
  after: FreightState
}): TonnesCo2ePerYear {
  const emissionsBeforeKg = calculateFreightEmissionsKg(before)
  const emissionsAfterKg = calculateFreightEmissionsKg(after)
  const reductionKg = emissionsBeforeKg.minus(emissionsAfterKg)
  return quantity<'TonnesCo2ePerYear'>(reductionKg.dividedBy(KILOGRAMS_PER_TONNE).toFixed())
}

function scaleFreightTransport({
  state,
  factor,
}: {
  state: FreightState
  factor: BigNumber
}): FreightState {
  const roadTonneKilometres = state.roadTonneKilometres.times(factor)
  const railTonneKilometres = state.railTonneKilometres.times(factor)
  const waterwayTonneKilometres = state.waterwayTonneKilometres.times(factor)
  return {
    ...state,
    roadTonneKilometres: quantity<'TonneKilometres'>(roadTonneKilometres.toFixed()),
    railTonneKilometres: quantity<'TonneKilometres'>(railTonneKilometres.toFixed()),
    waterwayTonneKilometres: quantity<'TonneKilometres'>(waterwayTonneKilometres.toFixed()),
  }
}

function scaleFreightEmissionFactors({
  state,
  ratios,
}: {
  state: FreightState
  ratios: { thermal: BigNumber; electric: BigNumber }
}): FreightState {
  const thermalEmissionFactor = state.thermalEmissionFactor.times(ratios.thermal)
  const electricEmissionFactor = state.electricEmissionFactor.times(ratios.electric)
  return {
    ...state,
    thermalEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>(thermalEmissionFactor.toFixed()),
    electricEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>(electricEmissionFactor.toFixed()),
  }
}

export {
  calculateFreightEmissions,
  calculateFreightEmissionsReduction,
  calculateRoadEmissionFactor,
  createFreightState,
  scaleFreightEmissionFactors,
  scaleFreightTransport,
}
export type { FreightState }
