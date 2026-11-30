import type BigNumber from 'bignumber.js'
import { toBig } from '../domain/big-number.ts'
import type { RelativeChange } from '../domain/units.ts'
import { toOutput } from './chain-stages.ts'
import type { PopulationProjection } from './combination.ts'

// Source : élément neutre de la multiplication, pour le facteur « 1 + évolution » de la population
const ONE: BigNumber = toBig('1')

function projectPopulation<S>({
  initial,
  final,
  evolution,
  scale,
  calculateEmissions,
  calculateReduction,
}: {
  initial: S
  final: S
  evolution: RelativeChange
  scale: (scaling: { state: S; factor: BigNumber }) => S
  calculateEmissions: (state: S) => BigNumber
  calculateReduction: (states: { before: S; after: S }) => BigNumber
}): PopulationProjection {
  const populationFactor = ONE.plus(evolution)
  const projected = scale({ state: final, factor: populationFactor })
  return {
    populationFactor: populationFactor.toFixed(),
    projectedEmissions: toOutput(calculateEmissions(projected)),
    netReduction: toOutput(calculateReduction({ before: initial, after: projected })),
  }
}

export { projectPopulation }
