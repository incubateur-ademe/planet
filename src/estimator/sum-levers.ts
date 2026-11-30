import { Result } from 'neverthrow'
import { computedStatusOf, ensureLevelComputed } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions, EstimateResult } from '../application/estimate/estimate-result.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { sum, toBig } from '../domain/big-number.ts'
import type { ComputedLevels, ComputedStatus, LeverId } from '../domain/lever-registry.ts'
import type { Level } from '../domain/territory.ts'
import { toOutput } from './chain-stages.ts'
import type { CombinationStep, LeverCombination } from './combination.ts'

type SummedLever = {
  readonly lever: LeverId
  readonly run: () => Result<{ estimate: EstimateResult; status: ComputedStatus }, EstimationError>
}

type SummedOutcome = {
  readonly combination: LeverCombination
  readonly statuses: readonly ComputedStatus[]
  readonly appliedAssumptions: AppliedAssumptions
}

function requestedLever<L extends LeverId, P>({
  lever,
  level,
  parameters,
  estimate,
}: {
  lever: L
  level: Level
  parameters: P | undefined
  estimate: (input: {
    level: ComputedLevels<L>
    parameters: P
  }) => Result<EstimateResult, EstimationError>
}): readonly SummedLever[] {
  if (parameters === undefined) return []
  return [
    {
      lever,
      run: () =>
        computedStatusOf({ lever, level }).andThen((status) =>
          ensureLevelComputed({ lever, level })
            .andThen((computedLevel) => estimate({ level: computedLevel, parameters }))
            .map((result) => ({ estimate: result, status })),
        ),
    },
  ]
}

function sumLevers(levers: readonly SummedLever[]): Result<SummedOutcome, EstimationError> {
  return Result.combine(
    levers.map(({ lever, run }) => run().map(({ estimate, status }) => ({ lever, estimate, status }))),
  ).map((results) => {
    const steps = results.reduce<readonly CombinationStep[]>((previousSteps, { lever, estimate }) => {
      const previousReductions = previousSteps.map((step) => toBig(step.reduction))
      const step: CombinationStep = {
        lever,
        reduction: toOutput(estimate.reduction),
        cumulativeReduction: toOutput(sum([...previousReductions, estimate.reduction])),
      }
      return [...previousSteps, step]
    }, [])
    return {
      combination: { reduction: toOutput(sum(results.map((result) => result.estimate.reduction))), steps },
      statuses: results.map((result) => result.status),
      appliedAssumptions: Object.fromEntries(
        results.flatMap((result) => Object.entries(result.estimate.appliedAssumptions)),
      ),
    }
  })
}

export { requestedLever, sumLevers }
export type { SummedLever, SummedOutcome }
