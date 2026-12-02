import type BigNumber from 'bignumber.js'
import { Result } from 'neverthrow'
import type { DataSource, DataSourceError } from '../../../domain/data-source.ts'
import { readTrajectoryValues, trajectoriesDataset } from './read-trajectory-values.ts'

type ConsumptionRatios = {
  readonly thermal: BigNumber
  readonly electric: BigNumber
  readonly gas: BigNumber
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
      readTrajectoryValues({ rows, series: 'consumption_diesel', year }),
      readTrajectoryValues({ rows, series: 'consumption_electric', year }),
      readTrajectoryValues({ rows, series: 'consumption_gas', year }),
    ]).map(([diesel, electric, gas]) => ({
      thermal: diesel.horizon.dividedBy(diesel.reference),
      electric: electric.horizon.dividedBy(electric.reference),
      gas: gas.horizon.dividedBy(gas.reference),
    })),
  )
}

export { readConsumptionRatios }
export type { ConsumptionRatios }
