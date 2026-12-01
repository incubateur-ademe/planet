import type BigNumber from 'bignumber.js'
import { Result, err } from 'neverthrow'
import { toBig } from '../../../domain/big-number.ts'
import { invalidDataset, type DataRow, type DataSourceError } from '../../../domain/data-source.ts'
import { interpolateAtYear, type TrajectoryPoint } from '../../../domain/trajectory.ts'
import { requireColumn } from '../../require-column.ts'

type TrajectoryValues = {
  readonly reference: BigNumber
  readonly horizon: BigNumber
}

const trajectoriesDataset = 'snbc3-poids-lourds/trajectories'

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports : les séries sont données à partir de 2023, année de référence
const REFERENCE_YEAR = toBig('2023')

function toPoints({
  rows,
  series,
}: {
  rows: readonly DataRow[]
  series: string
}): Result<readonly TrajectoryPoint[], DataSourceError> {
  return Result.combine(
    rows
      .filter((row) => row['series'] === series)
      .map((row) =>
        Result.combine([
          requireColumn({ dataset: trajectoriesDataset, row, column: 'year' }),
          requireColumn({ dataset: trajectoriesDataset, row, column: 'value' }),
        ]).map(([year, value]) => ({ year: toBig(year), value: toBig(value) })),
      ),
  )
}

function readTrajectoryValues({
  rows,
  series,
  year,
}: {
  rows: readonly DataRow[]
  series: string
  year: BigNumber
}): Result<TrajectoryValues, DataSourceError> {
  return toPoints({ rows, series }).andThen((points) =>
    Result.combine([
      interpolateAtYear({ points, year: REFERENCE_YEAR }),
      interpolateAtYear({ points, year }),
    ])
      .map(([reference, horizon]) => ({ reference, horizon }))
      .orElse((outOfTrajectory) =>
        err(
          invalidDataset({
            dataset: trajectoriesDataset,
            reason: 'empty_dataset',
            detail: `${series} : l’année ${outOfTrajectory.year} est hors de la trajectoire`,
          }),
        ),
      ),
  )
}

export { readTrajectoryValues, trajectoriesDataset }
export type { TrajectoryValues }
