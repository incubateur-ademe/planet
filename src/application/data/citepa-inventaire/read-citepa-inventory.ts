import type BigNumber from 'bignumber.js'
import type { Result } from 'neverthrow'
import { toBig } from '../../../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../../../domain/data-source.ts'
import type { Level, Territory } from '../../../domain/territory.ts'
import { requireColumn } from '../../require-column.ts'

type CitepaSector = 'transports' | 'residentiel' | 'dechets' | 'agriculture'

// Source : data/citepa-inventaire/manifest.json : un fichier par échelle de l'inventaire territorialisé du CITEPA
const DATASET_BY_LEVEL: Readonly<Record<Level, string>> = {
  region: 'citepa-inventaire/regions',
  departement: 'citepa-inventaire/departements',
  epci: 'citepa-inventaire/epcis',
}

function readCitepaInventory({
  dataSource,
  territory,
  sector,
}: {
  dataSource: DataSource
  territory: Territory<Level>
  sector: CitepaSector
}): Result<BigNumber, DataSourceError> {
  const dataset = DATASET_BY_LEVEL[territory.level]
  return dataSource
    .row(dataset, territory)
    .andThen((row) => requireColumn({ dataset, row, column: `${sector}_tco2e` }))
    .map(toBig)
}

export { readCitepaInventory }
export type { CitepaSector }
