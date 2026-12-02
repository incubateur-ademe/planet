import { sum } from '../../domain/big-number.ts'
import type { ResidentialConsumption } from '../../domain/residential-consumption.ts'
import {
  NO_WOOD_CONSUMPTION,
  toResidentialConsumption,
  withConsumption,
  type ResidentialState,
  type ResidentialVector,
} from '../../domain/residential-energy.ts'
import { HEATING_AND_HOT_WATER_SHARE } from '../../domain/residential-heating-shares.ts'
import { quantity } from '../../domain/units.ts'
import type { Fraction, MegawattHours } from '../../domain/units.ts'
import { HEATING_EFFICIENCY, type HeatingVector } from './heating-reference.ts'

type TargetShares = Readonly<Record<HeatingVector, Fraction>>

// Source : choix de conception, non validé : un territoire sans énergie de chauffage et d'ECS n'a pas de mix actuel
const NO_CURRENT_SHARE: Fraction = quantity<'Fraction'>('0')

// Source : le total d'un vecteur vaut 100 % de sa consommation : la part hors chauffage et ECS est le complément de HEATING_AND_HOT_WATER_SHARE
const WHOLE_CONSUMPTION: Fraction = quantity<'Fraction'>('1')

type ConsumptionHistory = {
  readonly consumption: ResidentialConsumption
  readonly initialConsumption: ResidentialConsumption
}

function currentFinalEnergy({
  consumption,
  initialConsumption,
  wood,
}: ConsumptionHistory & { wood: MegawattHours }): Readonly<Record<HeatingVector, MegawattHours>> {
  const final = (vector: Exclude<HeatingVector, 'wood'>): MegawattHours => {
    const otherUsesShare = WHOLE_CONSUMPTION.minus(HEATING_AND_HOT_WATER_SHARE[vector])
    const otherUses = initialConsumption[vector].times(otherUsesShare)
    return quantity<'MegawattHours'>(consumption[vector].minus(otherUses).toFixed())
  }
  return {
    electricity: final('electricity'),
    naturalGas: final('naturalGas'),
    fuelOil: final('fuelOil'),
    wood,
    heat: final('heat'),
  }
}

type CurrentUsefulShares = {
  readonly usefulEnergy: MegawattHours
  readonly shares: TargetShares
}

function calculateCurrentUsefulShares(history: ConsumptionHistory): CurrentUsefulShares {
  const current = currentFinalEnergy({ ...history, wood: NO_WOOD_CONSUMPTION })
  const usefulOf = (vector: HeatingVector): MegawattHours =>
    quantity<'MegawattHours'>(current[vector].times(HEATING_EFFICIENCY[vector]).toFixed())
  const usefulEnergy = quantity<'MegawattHours'>(
    sum([
      usefulOf('electricity'),
      usefulOf('naturalGas'),
      usefulOf('fuelOil'),
      usefulOf('wood'),
      usefulOf('heat'),
    ]).toFixed(),
  )
  const shareOf = (vector: HeatingVector): Fraction =>
    usefulEnergy.isZero()
      ? NO_CURRENT_SHARE
      : quantity<'Fraction'>(usefulOf(vector).dividedBy(usefulEnergy).toFixed())
  return {
    usefulEnergy,
    shares: {
      electricity: shareOf('electricity'),
      naturalGas: shareOf('naturalGas'),
      fuelOil: shareOf('fuelOil'),
      wood: shareOf('wood'),
      heat: shareOf('heat'),
    },
  }
}

function applyResidentielChangementSystemeChauffage({
  state,
  targetShares,
  initialConsumption,
}: {
  state: ResidentialState
  targetShares: TargetShares
  initialConsumption: ResidentialConsumption
}): ResidentialState {
  const vectors: readonly HeatingVector[] = ['electricity', 'naturalGas', 'fuelOil', 'wood', 'heat']
  const current = currentFinalEnergy({
    consumption: toResidentialConsumption(state),
    initialConsumption,
    wood: state.consumption.wood,
  })
  const usefulEnergy = sum(vectors.map((vector) => current[vector].times(HEATING_EFFICIENCY[vector])))
  if (usefulEnergy.isZero()) return state
  const shiftedConsumption = Object.fromEntries(
    vectors.map((vector) => {
      const targetUsefulEnergy = usefulEnergy.times(targetShares[vector])
      const targetFinalEnergy = targetUsefulEnergy.dividedBy(HEATING_EFFICIENCY[vector])
      const avoidedEnergy = current[vector].minus(targetFinalEnergy)
      return [vector, quantity<'MegawattHours'>(state.consumption[vector].minus(avoidedEnergy).toFixed())]
    }),
  ) as Record<HeatingVector, MegawattHours>
  const consumption: Readonly<Record<ResidentialVector, MegawattHours>> = {
    ...state.consumption,
    ...shiftedConsumption,
  }
  return withConsumption({ state, consumption })
}

export { applyResidentielChangementSystemeChauffage, calculateCurrentUsefulShares }
export type { CurrentUsefulShares, TargetShares }
