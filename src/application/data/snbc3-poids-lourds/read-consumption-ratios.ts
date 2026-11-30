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

type ConsumptionRatios = {
  readonly thermal: BigNumber
  readonly electric: BigNumber
  readonly dieselReference: BigNumber
  readonly dieselHorizon: BigNumber
  readonly electricReference: BigNumber
  readonly electricHorizon: BigNumber
}

const trajectoriesDataset = 'snbc3-poids-lourds/trajectories'

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports : la consommation moyenne réelle du parc est donnée à partir de 2023, année de référence des ratios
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

function valuesOf({
  rows,
  series,
  year,
}: {
  rows: readonly DataRow[]
  series: string
  year: BigNumber
}): Result<{ reference: BigNumber; horizon: BigNumber }, DataSourceError> {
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
            detail: `${series}: year ${outOfTrajectory.year} is outside the trajectory`,
          }),
        ),
      ),
  )
}

function readConsumptionRatios({
  dataSource,
  year,
}: {
  dataSource: DataSource
  year: BigNumber
}): Result<ConsumptionRatios, DataSourceError> {
  return dataSource.rows(trajectoriesDataset).andThen((rows) =>
    Result.combine([
      valuesOf({ rows, series: 'consumption_diesel', year }),
      valuesOf({ rows, series: 'consumption_electric', year }),
    ]).map(([diesel, electric]) => ({
      thermal: diesel.horizon.dividedBy(diesel.reference),
      electric: electric.horizon.dividedBy(electric.reference),
      dieselReference: diesel.reference,
      dieselHorizon: diesel.horizon,
      electricReference: electric.reference,
      electricHorizon: electric.horizon,
    })),
  )
}

export { readConsumptionRatios }
export type { ConsumptionRatios }
