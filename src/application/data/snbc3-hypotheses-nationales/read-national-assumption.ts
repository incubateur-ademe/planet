import type BigNumber from 'bignumber.js'
import { Result, err } from 'neverthrow'
import { toBig } from '../../../domain/big-number.ts'
import {
  invalidDataset,
  type DataRow,
  type DataSource,
  type DataSourceError,
} from '../../../domain/data-source.ts'
import { interpolateAtYear, type TrajectoryPoint } from '../../../domain/trajectory.ts'
import { requireColumn } from '../../require-column.ts'

type NationalSeries =
  | 'vp_gasoline_l_per_100km'
  | 'vp_diesel_l_per_100km'
  | 'vp_electric_kwh_per_100km'
  | 'biofuel_gasoline_share'
  | 'biomethane_share'
  | 'genetic_selection_reduction'

const trajectoriesDataset = 'snbc3-hypotheses-nationales/trajectories'

function toPoints({
  rows,
  series,
}: {
  rows: readonly DataRow[]
  series: NationalSeries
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

function readNationalAssumption({
  dataSource,
  series,
  year,
}: {
  dataSource: DataSource
  series: NationalSeries
  year: BigNumber
}): Result<BigNumber, DataSourceError> {
  return dataSource
    .rows(trajectoriesDataset)
    .andThen((rows) => toPoints({ rows, series }))
    .andThen((points) =>
      interpolateAtYear({ points, year }).orElse((outOfTrajectory) =>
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

export { readNationalAssumption }
export type { NationalSeries }
