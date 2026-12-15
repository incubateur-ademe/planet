import { Result, err, ok } from 'neverthrow'
import { requireColumn } from '../../application/require-column.ts'
import { sum, toBig } from '../../domain/big-number.ts'
import { invalidDataset, type DataRow, type InvalidDataset } from '../../domain/data-source.ts'
import { parseCsvText } from '../../infrastructure/csv/parse-csv-text.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'
import { roundToLoaderPrecision } from '../round-to-loader-precision.ts'
import { toCsvText } from '../to-csv-text.ts'

type CitepaInventoryBuild = {
  readonly csv: string
  readonly rowCount: number
  readonly totals: Readonly<Record<string, string>>
}

type SectorEmissions = {
  readonly code: string
  readonly sector: string
  readonly value: string
}

const sourceDataset = 'citepa-inventaire/sources'

// Source : inventaire territorialisé du CITEPA, dernière édition (2023), qui porte sur l'année 2021 ; data.gouv.fr, « Émissions de gaz à effet de serre annuelles par secteur », colonne date_mesure
const INVENTORY_DATE = '2021-01-01'

// Source : inventaire territorialisé du CITEPA, colonne secteur : les secteurs des scénarios globaux enchaînés (transport de personnes et de marchandises, résidentiel, déchets)
const SECTOR_COLUMNS = [
  { sector: 'Transports', column: 'transports_tco2e' },
  { sector: 'Résidentiel', column: 'residentiel_tco2e' },
  { sector: 'Déchets', column: 'dechets_tco2e' },
  { sector: 'Agriculture', column: 'agriculture_tco2e' },
] as const

const trackedSectors: readonly string[] = SECTOR_COLUMNS.map(({ sector }) => sector)

function toSectorEmissions({
  row,
  sourceCodeColumn,
}: {
  row: DataRow
  sourceCodeColumn: string
}): Result<SectorEmissions, InvalidDataset> {
  return Result.combine([
    requireColumn({ dataset: sourceDataset, row, column: sourceCodeColumn }),
    requireColumn({ dataset: sourceDataset, row, column: 'secteur' }),
    requireColumn({ dataset: sourceDataset, row, column: 'valeur' }),
  ]).andThen(([code, sector, valueText]) =>
    roundToLoaderPrecision({ dataset: sourceDataset, column: 'valeur', text: valueText }).map((value) => ({
      code,
      sector,
      value,
    })),
  )
}

function toTerritoryRow({
  emissions,
  code,
}: {
  emissions: readonly SectorEmissions[]
  code: string
}): Result<readonly string[], readonly string[]> {
  const cells = SECTOR_COLUMNS.map(({ sector }) => {
    const matches = emissions.filter((entry) => entry.code === code && entry.sector === sector)
    const [first] = matches
    if (first === undefined) return err(`manque ${code} ${sector}`)
    return matches.length > 1 ? err(`doublon ${code} ${sector}`) : ok(first.value)
  })
  return Result.combineWithAllErrors(cells).map((values) => [code, ...values])
}

function toTerritoryRows(emissions: readonly SectorEmissions[]): Result<readonly (readonly string[])[], InvalidDataset> {
  const codes = [...new Set(emissions.map(({ code }) => code))]
  if (codes.length === 0) {
    return err(invalidDataset({ dataset: sourceDataset, reason: 'empty_dataset', detail: 'aucune ligne de 2021' }))
  }
  return Result.combineWithAllErrors(codes.map((code) => toTerritoryRow({ emissions, code }))).mapErr((problems) =>
    invalidDataset({ dataset: sourceDataset, reason: 'empty_dataset', detail: problems.flat().join(' ') }),
  )
}

function totalsOf(emissions: readonly SectorEmissions[]): Readonly<Record<string, string>> {
  return Object.fromEntries(
    SECTOR_COLUMNS.map(({ sector, column }) => [
      column,
      sum(emissions.filter((entry) => entry.sector === sector).map(({ value }) => toBig(value))).toFixed(),
    ]),
  )
}

function buildCitepaInventory({
  sourceCsv,
  sourceCodeColumn,
  codeColumn,
}: {
  sourceCsv: string
  sourceCodeColumn: string
  codeColumn: string
}): Result<CitepaInventoryBuild, InvalidDataset> {
  return parseCsvText({ text: sourceCsv, delimiter: ',' })
    .mapErr(toInvalidDataset(sourceDataset))
    .map((rows) => rows.filter((row) => row['date_mesure'] === INVENTORY_DATE))
    .andThen((rows) => Result.combine(rows.map((row) => toSectorEmissions({ row, sourceCodeColumn }))))
    .map((emissions) => emissions.filter(({ sector }) => trackedSectors.includes(sector)))
    .andThen((emissions) =>
      toTerritoryRows(emissions).andThen((rows) =>
        toCsvText({
          dataset: sourceDataset,
          columns: [codeColumn, ...SECTOR_COLUMNS.map(({ column }) => column)],
          rows,
        }).map((csv) => ({ csv, rowCount: rows.length, totals: totalsOf(emissions) })),
      ),
    )
}

export { buildCitepaInventory }
export type { CitepaInventoryBuild }
