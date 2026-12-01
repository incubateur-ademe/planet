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

type ForestTrajectories = {
  readonly sinkReference: BigNumber
  readonly sinkHorizon: BigNumber
  readonly harvestReference: BigNumber
  readonly harvestHorizon: BigNumber
}

const trajectoriesDataset = 'snbc3-foret/trajectories'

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

function valueAt({
  rows,
  series,
  year,
}: {
  rows: readonly DataRow[]
  series: string
  year: BigNumber
}): Result<BigNumber, DataSourceError> {
  return toPoints({ rows, series }).andThen((points) =>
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

function readForestTrajectories({
  dataSource,
  referenceYear,
  horizonYear,
}: {
  dataSource: DataSource
  referenceYear: BigNumber
  horizonYear: BigNumber
}): Result<ForestTrajectories, DataSourceError> {
  return dataSource.rows(trajectoriesDataset).andThen((rows) =>
    Result.combine([
      valueAt({ rows, series: 'forest_sink_mtco2e', year: referenceYear }),
      valueAt({ rows, series: 'forest_sink_mtco2e', year: horizonYear }),
      valueAt({ rows, series: 'harvest_mtco2', year: referenceYear }),
      valueAt({ rows, series: 'harvest_mtco2', year: horizonYear }),
    ]).map(([sinkReference, sinkHorizon, harvestReference, harvestHorizon]) => ({
      sinkReference,
      sinkHorizon,
      harvestReference,
      harvestHorizon,
    })),
  )
}

export { readForestTrajectories }
export type { ForestTrajectories }
