import type BigNumber from 'bignumber.js'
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

export { detailProjection }
export type { ProjectionStage }
