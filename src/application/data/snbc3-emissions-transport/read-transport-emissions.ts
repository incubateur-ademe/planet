import type BigNumber from 'bignumber.js'
import { Result, err } from 'neverthrow'
import { toBig } from '../../../domain/big-number.ts'
import { invalidDataset, type DataRow, type DataSource, type DataSourceError } from '../../../domain/data-source.ts'
import { requireColumn } from '../../require-column.ts'

type TransportEmissionCategory =
  | 'voitures_domicile_travail'
  | 'voitures_autres_motifs'
  | 'bus_cars'
  | 'deux_roues'
  | 'vul'
  | 'poids_lourds'
  | 'non_routier'

const emissionsDataset = 'snbc3-emissions-transport/emissions'

function readCategory({
  rows,
  category,
}: {
  rows: readonly DataRow[]
  category: TransportEmissionCategory
}): Result<BigNumber, DataSourceError> {
  const row = rows.find((candidate) => candidate['category'] === category)
  if (row === undefined) {
    return err(invalidDataset({ dataset: emissionsDataset, reason: 'empty_dataset', detail: `manque ${category}` }))
  }
  return requireColumn({ dataset: emissionsDataset, row, column: 'value' }).map(toBig)
}

function readTransportEmissions<Category extends TransportEmissionCategory>({
  dataSource,
  categories,
}: {
  dataSource: DataSource
  categories: readonly Category[]
}): Result<Readonly<Record<Category, BigNumber>>, DataSourceError> {
  return dataSource
    .rows(emissionsDataset)
    .andThen((rows) =>
      Result.combine(categories.map((category) => readCategory({ rows, category }).map((value) => [category, value] as const))),
    )
    .map((entries) => Object.fromEntries(entries) as Record<Category, BigNumber>)
}

export { readTransportEmissions }
export type { TransportEmissionCategory }
