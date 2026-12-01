import { Result, err, ok } from 'neverthrow'
import { requireColumn } from '../../application/require-column.ts'
import { sum, toBig } from '../../domain/big-number.ts'
import { invalidDataset, type DataRow, type InvalidDataset } from '../../domain/data-source.ts'
import { parseCsvText } from '../../infrastructure/csv/parse-csv-text.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'
import { roundToLoaderPrecision } from '../round-to-loader-precision.ts'
import { toCsvText } from '../to-csv-text.ts'

type ForestTrajectoriesBuild = {
  readonly csv: string
  readonly rowCount: number
  readonly totals: Readonly<Record<string, string>>
}

type Trajectory = {
  readonly series: string
  readonly year: string
  readonly value: string
}

const dataset = 'snbc3-foret/trajectories'
const sourceDataset = 'snbc3-foret/sources/snbc3-hypotheses-run3-foret.csv'

// Source : data/snbc3-foret/manifest.json, colonnes de trajectories.csv
const COLUMNS = ['trajectory_id', 'series', 'year', 'value'] as const

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille UTCATF : « Forêts (hors sols) » de la ligne 119 (2024, 2030, 2035, 2040, 2045 et 2050), « Prélèvements » de la ligne 30 (2021, 2030, 2040 et 2050, les années 2035 et 2045 étant vides) et « Surface totale de forêt » de la ligne 41 (2020, 2030 et 2050, les autres années étant vides)
const YEARS_BY_SERIES: Readonly<Record<string, readonly string[]>> = {
  forest_sink_mtco2e: ['2024', '2030', '2035', '2040', '2045', '2050'],
  harvest_mtco2: ['2021', '2030', '2040', '2050'],
  forest_area_kha: ['2020', '2030', '2050'],
}

function toTrajectory(row: DataRow): Result<Trajectory, InvalidDataset> {
  return Result.combine([
    requireColumn({ dataset: sourceDataset, row, column: 'serie' }),
    requireColumn({ dataset: sourceDataset, row, column: 'annee' }),
    requireColumn({ dataset: sourceDataset, row, column: 'valeur' }),
  ]).andThen(([series, year, valueText]) =>
    series in YEARS_BY_SERIES
      ? roundToLoaderPrecision({ dataset: sourceDataset, column: 'valeur', text: valueText }).map((value) => ({
          series,
          year,
          value,
        }))
      : err(invalidDataset({ dataset: sourceDataset, reason: 'unreadable', detail: `series ${series} is unknown` })),
  )
}

function checkCompleteness(trajectories: readonly Trajectory[]): Result<readonly Trajectory[], InvalidDataset> {
  const present = new Set(trajectories.map(({ series, year }) => `${series}:${year}`))
  const unexpected = trajectories.filter(
    ({ series, year }) => !(YEARS_BY_SERIES[series] ?? []).includes(year),
  )
  const missing = Object.entries(YEARS_BY_SERIES).flatMap(([series, years]) =>
    years.filter((year) => !present.has(`${series}:${year}`)).map((year) => `${series}:${year}`),
  )
  const problems = [
    ...missing.map((key) => `missing ${key}`),
    ...unexpected.map(({ series, year }) => `unexpected ${series}:${year}`),
  ]
  return problems.length === 0
    ? ok(trajectories)
    : err(invalidDataset({ dataset: sourceDataset, reason: 'empty_dataset', detail: problems.join(' ') }))
}

function buildForestTrajectories(sourceCsv: string): Result<ForestTrajectoriesBuild, InvalidDataset> {
  return parseCsvText({ text: sourceCsv, delimiter: ',' })
    .mapErr(toInvalidDataset(sourceDataset))
    .andThen((rows) => Result.combine(rows.map(toTrajectory)))
    .andThen(checkCompleteness)
    .andThen((trajectories) =>
      toCsvText({
        dataset,
        columns: COLUMNS,
        rows: trajectories.map(({ series, year, value }) => [`${series}:${year}`, series, year, value]),
      }).map((csv) => ({
        csv,
        rowCount: trajectories.length,
        totals: { value: sum(trajectories.map(({ value }) => toBig(value))).toFixed() },
      })),
    )
}

export { buildForestTrajectories }
