import type BigNumber from 'bignumber.js'
import { roundOutput } from '../domain/big-number.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import type { CombinationStep } from './combination.ts'

type Stage<S> = {
  readonly lever: LeverId
  readonly apply: (state: S) => S
}

type Chain<S> = {
  readonly final: S
  readonly steps: readonly CombinationStep[]
}

function toOutput(value: BigNumber): string {
  return roundOutput(value).toFixed()
}

function chainStages<S>({
  initial,
  stages,
  calculateReduction,
}: {
  initial: S
  stages: readonly Stage<S>[]
  calculateReduction: (states: { before: S; after: S }) => BigNumber
}): Chain<S> {
  return stages.reduce<Chain<S>>(
    (chain, stage) => {
      const next = stage.apply(chain.final)
      const step: CombinationStep = {
        lever: stage.lever,
        reduction: toOutput(calculateReduction({ before: chain.final, after: next })),
        cumulativeReduction: toOutput(calculateReduction({ before: initial, after: next })),
      }
      return { final: next, steps: [...chain.steps, step] }
    },
    { final: initial, steps: [] },
  )
}

export { chainStages, toOutput }
export type { Stage }
