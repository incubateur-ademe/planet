import type BigNumber from 'bignumber.js'
import type { Result } from 'neverthrow'
import { toBig } from '../../../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../../../domain/data-source.ts'
import { readTrajectoryValues, trajectoriesDataset } from './read-trajectory-values.ts'

type BiofuelEmissionFactorRatio = {
  readonly ratio: BigNumber
  readonly referenceIncorporation: BigNumber
  readonly horizonIncorporation: BigNumber
}

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.3 et feuille `Scénario global transport` : FE du diesel × (1 − (part cible de biocarburant − part actuelle))
const ONE: BigNumber = toBig('1')

function readBiofuelEmissionFactorRatio({
  dataSource,
  year,
}: {
  dataSource: DataSource
  year: BigNumber
}): Result<BiofuelEmissionFactorRatio, DataSourceError> {
  return dataSource.rows(trajectoriesDataset).andThen((rows) =>
    readTrajectoryValues({ rows, series: 'biofuel_incorporation_diesel', year }).map(
      ({ reference, horizon }) => {
        const increase = horizon.minus(reference)
        return {
          ratio: ONE.minus(increase),
          referenceIncorporation: reference,
          horizonIncorporation: horizon,
        }
      },
    ),
  )
}

export { readBiofuelEmissionFactorRatio }
export type { BiofuelEmissionFactorRatio }
