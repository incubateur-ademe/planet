import type BigNumber from 'bignumber.js'
import { Result, err, ok } from 'neverthrow'
import { toBig } from '../../../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../../../domain/data-source.ts'
import type { Level, Territory } from '../../../domain/territory.ts'
import { requireColumn } from '../../require-column.ts'

type OrecSector = 'transports' | 'residentiel' | 'dechets'

type OrecInventory = {
  readonly emissions: BigNumber
  readonly year: string
  readonly status: string
  readonly observatory: string
}

function readOrecInventory({
  dataSource,
  territory,
  sector,
}: {
  dataSource: DataSource
  territory: Territory<Level>
  sector: OrecSector
}): Result<OrecInventory | undefined, DataSourceError> {
  const dataset = `orec-bouquet/${sector}`
  return dataSource
    .row(dataset, territory)
    .andThen((row) =>
      Result.combine([
        requireColumn({ dataset, row, column: 'emissions_tco2e' }),
        requireColumn({ dataset, row, column: 'annee' }),
        requireColumn({ dataset, row, column: 'statut' }),
        requireColumn({ dataset, row, column: 'observatoire' }),
      ]),
    )
    .map(([emissions, year, status, observatory]): OrecInventory | undefined => ({
      emissions: toBig(emissions),
      year,
      status,
      observatory,
    }))
    .orElse((error) => (error.kind === 'missing_data' ? ok(undefined) : err(error)))
}

export { readOrecInventory }
export type { OrecInventory, OrecSector }
