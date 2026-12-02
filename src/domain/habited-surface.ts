import type BigNumber from 'bignumber.js'
import { toBig } from './big-number.ts'
import type { RelativeChange } from './units.ts'

// Source : feuille SG Résidentiel du tableur PlanET, formes E251:J252 : surface par habitant future = actuelle × 1 ÷ (1 + % de densification)
const ONE: BigNumber = toBig('1')

// Source : feuille SG Résidentiel du tableur PlanET, ligne 250 : la première formule s'applique si la population augmente, la seconde si elle diminue
const NO_POPULATION_CHANGE: BigNumber = toBig('0')

function calculateHabitedSurfaceFactor({
  populationEvolution,
  residentDensification,
  newcomerDensification,
}: {
  populationEvolution: RelativeChange
  residentDensification: RelativeChange
  newcomerDensification: RelativeChange
}): BigNumber {
  const residentDivisor = ONE.plus(residentDensification)
  const residentSurfaceRatio = ONE.dividedBy(residentDivisor)
  if (populationEvolution.isLessThanOrEqualTo(NO_POPULATION_CHANGE)) {
    const populationFactor = ONE.plus(populationEvolution)
    return populationFactor.times(residentSurfaceRatio)
  }
  const newcomerDivisor = ONE.plus(newcomerDensification)
  const newcomerSurfaceRatio = populationEvolution.dividedBy(newcomerDivisor)
  return residentSurfaceRatio.plus(newcomerSurfaceRatio)
}

export { calculateHabitedSurfaceFactor }
