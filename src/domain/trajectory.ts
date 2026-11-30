import type BigNumber from 'bignumber.js'
import { err, ok, type Result } from 'neverthrow'

type TrajectoryPoint = {
  readonly year: BigNumber
  readonly value: BigNumber
}

type YearOutOfTrajectory = {
  readonly kind: 'year_out_of_trajectory'
  readonly year: string
}

function closest({
  candidates,
  isCloser,
}: {
  candidates: readonly TrajectoryPoint[]
  isCloser: (candidate: TrajectoryPoint, best: TrajectoryPoint) => boolean
}): TrajectoryPoint | undefined {
  return candidates.reduce<TrajectoryPoint | undefined>(
    (best, candidate) => (best === undefined || isCloser(candidate, best) ? candidate : best),
    undefined,
  )
}

function interpolateAtYear({
  points,
  year,
}: {
  points: readonly TrajectoryPoint[]
  year: BigNumber
}): Result<BigNumber, YearOutOfTrajectory> {
  const before = closest({
    candidates: points.filter((point) => point.year.isLessThanOrEqualTo(year)),
    isCloser: (candidate, best) => candidate.year.isGreaterThan(best.year),
  })
  const after = closest({
    candidates: points.filter((point) => point.year.isGreaterThanOrEqualTo(year)),
    isCloser: (candidate, best) => candidate.year.isLessThan(best.year),
  })
  if (before === undefined || after === undefined) {
    return err({ kind: 'year_out_of_trajectory', year: year.toFixed() })
  }
  const span = after.year.minus(before.year)
  if (span.isZero()) return ok(before.value)
  const elapsed = year.minus(before.year)
  const elapsedShare = elapsed.dividedBy(span)
  const change = after.value.minus(before.value)
  const shareOfChange = change.times(elapsedShare)
  return ok(before.value.plus(shareOfChange))
}

export { interpolateAtYear }
export type { TrajectoryPoint, YearOutOfTrajectory }
