import type BigNumber from 'bignumber.js'
import { sum, toBig } from './big-number.ts'
import {
  convertToKgPerKwh,
  ELECTRICITY_APPLIED_EMISSION_FACTOR,
  FUEL_OIL_EMISSION_FACTOR,
  LIQUEFIED_PETROLEUM_GAS_EMISSION_FACTOR,
  NATURAL_GAS_EMISSION_FACTOR,
} from './emission-factors.ts'
import type { ResidentialConsumption } from './residential-consumption.ts'
import type { ResidentialEnergyVector } from './residential-heating-shares.ts'
import { quantity, type KgCo2ePerKwh, type MegawattHours, type TonnesCo2ePerYear } from './units.ts'

type ResidentialVector = ResidentialEnergyVector | 'wood'

type ResidentialState = {
  readonly consumption: Readonly<Record<ResidentialVector, MegawattHours>>
  readonly emissionFactors: Readonly<Record<ResidentialVector, KgCo2ePerKwh>>
}

// Source : documentation fonctionnelle PlanET (juin 2026), pp. 52-53 : le bois est absent des données INSEE et sa consommation de base vaut 0 ; limite reconnue
const NO_WOOD_CONSUMPTION: MegawattHours = quantity<'MegawattHours'>('0')

// Source : documentation fonctionnelle PlanET (juin 2026), pp. 52-53 : facteur d'émission du bois à 0, les émissions sont comptées au prélèvement de bois
const WOOD_EMISSION_FACTOR: KgCo2ePerKwh = quantity<'KgCo2ePerKwh'>('0')

// Source : src/domain/residential-heating-shares.ts : les cinq vecteurs de consommation résidentielle, plus le bois que le changement de système de chauffage peut introduire
const RESIDENTIAL_VECTORS: readonly ResidentialVector[] = [
  'electricity',
  'naturalGas',
  'fuelOil',
  'liquefiedPetroleumGas',
  'wood',
  'heat',
]

function createResidentialState({
  consumption,
  heatEmissionFactor,
}: {
  consumption: ResidentialConsumption
  heatEmissionFactor: KgCo2ePerKwh
}): ResidentialState {
  return {
    consumption: { ...consumption, wood: NO_WOOD_CONSUMPTION },
    emissionFactors: {
      electricity: ELECTRICITY_APPLIED_EMISSION_FACTOR,
      naturalGas: convertToKgPerKwh(NATURAL_GAS_EMISSION_FACTOR),
      fuelOil: convertToKgPerKwh(FUEL_OIL_EMISSION_FACTOR),
      liquefiedPetroleumGas: convertToKgPerKwh(LIQUEFIED_PETROLEUM_GAS_EMISSION_FACTOR),
      wood: WOOD_EMISSION_FACTOR,
      heat: heatEmissionFactor,
    },
  }
}

function toResidentialConsumption(state: ResidentialState): ResidentialConsumption {
  return {
    electricity: state.consumption.electricity,
    naturalGas: state.consumption.naturalGas,
    fuelOil: state.consumption.fuelOil,
    liquefiedPetroleumGas: state.consumption.liquefiedPetroleumGas,
    heat: state.consumption.heat,
  }
}

function calculateResidentialVectorsEmissions({
  state,
  vectors,
}: {
  state: ResidentialState
  vectors: readonly ResidentialVector[]
}): TonnesCo2ePerYear {
  const emissionsByVector = vectors.map((vector) => state.consumption[vector].times(state.emissionFactors[vector]))
  return quantity<'TonnesCo2ePerYear'>(sum(emissionsByVector).toFixed())
}

function calculateResidentialEmissions(state: ResidentialState): TonnesCo2ePerYear {
  return calculateResidentialVectorsEmissions({ state, vectors: RESIDENTIAL_VECTORS })
}

function calculateResidentialEmissionsReduction({
  before,
  after,
}: {
  before: ResidentialState
  after: ResidentialState
}): TonnesCo2ePerYear {
  const reduction = calculateResidentialEmissions(before).minus(calculateResidentialEmissions(after))
  return quantity<'TonnesCo2ePerYear'>(reduction.toFixed())
}

type ResidentialEvolution = {
  readonly electricityFactorReduction: BigNumber
  readonly naturalGasFactorReduction: BigNumber
  readonly heatFactorReduction: BigNumber
  readonly reboundIncrease: BigNumber
}

// Source : élément neutre de la soustraction « 1 − baisse », pour les facteurs d'émission qui évoluent
const ONE: BigNumber = toBig('1')

function evolveEmissionFactor({ factor, reduction }: { factor: KgCo2ePerKwh; reduction: BigNumber }): KgCo2ePerKwh {
  const remainingShare = ONE.minus(reduction)
  return quantity<'KgCo2ePerKwh'>(factor.times(remainingShare).toFixed())
}

function evolveResidentialState({
  state,
  scaleFactor,
  evolution,
}: {
  state: ResidentialState
  scaleFactor: BigNumber
  evolution: ResidentialEvolution
}): ResidentialState {
  const consumptionFactor = scaleFactor.plus(evolution.reboundIncrease)
  const projected = scaleResidentialConsumption({ state, factor: consumptionFactor })
  return {
    ...projected,
    emissionFactors: {
      ...projected.emissionFactors,
      electricity: evolveEmissionFactor({
        factor: projected.emissionFactors.electricity,
        reduction: evolution.electricityFactorReduction,
      }),
      naturalGas: evolveEmissionFactor({
        factor: projected.emissionFactors.naturalGas,
        reduction: evolution.naturalGasFactorReduction,
      }),
      heat: evolveEmissionFactor({ factor: projected.emissionFactors.heat, reduction: evolution.heatFactorReduction }),
    },
  }
}

function withConsumption({
  state,
  consumption,
}: {
  state: ResidentialState
  consumption: Readonly<Record<ResidentialVector, MegawattHours>>
}): ResidentialState {
  return { ...state, consumption }
}

function scaleResidentialConsumption({
  state,
  factor,
}: {
  state: ResidentialState
  factor: BigNumber
}): ResidentialState {
  const consumption = Object.fromEntries(
    RESIDENTIAL_VECTORS.map((vector) => [
      vector,
      quantity<'MegawattHours'>(state.consumption[vector].times(factor).toFixed()),
    ]),
  ) as Record<ResidentialVector, MegawattHours>
  return withConsumption({ state, consumption })
}

export {
  calculateResidentialEmissions,
  calculateResidentialEmissionsReduction,
  calculateResidentialVectorsEmissions,
  createResidentialState,
  evolveResidentialState,
  NO_WOOD_CONSUMPTION,
  RESIDENTIAL_VECTORS,
  scaleResidentialConsumption,
  toResidentialConsumption,
  withConsumption,
}
export type { ResidentialEvolution, ResidentialState, ResidentialVector }
