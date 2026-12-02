import type BigNumber from 'bignumber.js'
import { toBig } from '../domain/big-number.ts'
import { toOutput } from './chain-stages.ts'
import type { ProjectionEvolution, ProjectionStep } from './combination.ts'

type ProjectionStage<S> = {
  readonly evolution: ProjectionEvolution
  readonly applied: boolean
  readonly reached: S
}

type Detail<S> = { readonly previous: S; readonly steps: readonly ProjectionStep[] }

function detailProjection<S>({
  start,
  stages,
  calculateReduction,
}: {
  start: S
  stages: readonly ProjectionStage<S>[]
  calculateReduction: (states: { before: S; after: S }) => BigNumber
}): readonly ProjectionStep[] {
  return stages.reduce<Detail<S>>(
    ({ previous, steps }, stage) => {
      if (!stage.applied) return { previous: stage.reached, steps }
      const step: ProjectionStep = {
        evolution: stage.evolution,
        reduction: toOutput(calculateReduction({ before: previous, after: stage.reached })),
        cumulativeReduction: toOutput(calculateReduction({ before: start, after: stage.reached })),
      }
      return { previous: stage.reached, steps: [...steps, step] }
    },
    { previous: start, steps: [] },
  ).steps
}

// Source : élément neutre de l'addition : aucune réduction cumulée avant la première évolution
const NO_REDUCTION: BigNumber = toBig('0')

type IndependentEvolution = {
  readonly evolution: ProjectionEvolution
  readonly applied: boolean
  readonly reduction: BigNumber
}

type Accumulation = { readonly cumulative: BigNumber; readonly steps: readonly ProjectionStep[] }

function accumulateIndependentEvolutions(evolutions: readonly IndependentEvolution[]): readonly ProjectionStep[] {
  return evolutions.reduce<Accumulation>(
    ({ cumulative, steps }, { evolution, applied, reduction }) => {
      if (!applied) return { cumulative, steps }
      const next = cumulative.plus(reduction)
      return {
        cumulative: next,
        steps: [...steps, { evolution, reduction: toOutput(reduction), cumulativeReduction: toOutput(next) }],
      }
    },
    { cumulative: NO_REDUCTION, steps: [] },
  ).steps
}

export { accumulateIndependentEvolutions, detailProjection }
export type { IndependentEvolution, ProjectionStage }
