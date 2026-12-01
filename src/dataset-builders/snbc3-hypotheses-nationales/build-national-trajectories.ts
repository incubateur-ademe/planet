import { Result, err, ok } from 'neverthrow'
import { requireColumn } from '../../application/require-column.ts'
import { sum, toBig } from '../../domain/big-number.ts'
import { invalidDataset, type DataRow, type InvalidDataset } from '../../domain/data-source.ts'
import { parseCsvText } from '../../infrastructure/csv/parse-csv-text.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'
import { roundToLoaderPrecision } from '../round-to-loader-precision.ts'
import { toCsvText } from '../to-csv-text.ts'

type NationalTrajectoriesBuild = {
  readonly csv: string
  readonly rowCount: number
  readonly totals: Readonly<Record<string, string>>
}

type Trajectory = {
  readonly series: string
  readonly year: string
  readonly value: string
}

const dataset = 'snbc3-hypotheses-nationales/trajectories'
const sourceDataset = 'snbc3-hypotheses-nationales/sources/snbc3-hypotheses-run3-nationales.csv'

// Source : data/snbc3-hypotheses-nationales/manifest.json, colonnes de trajectories.csv
const COLUMNS = ['trajectory_id', 'series', 'year', 'value'] as const

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx : feuille Transports, consommation moyenne réelle du parc roulant des voitures particulières (lignes 129 à 131) et taux d'incorporation de biocarburants dans l'essence (ligne 233), aux années 2023, 2030, 2035, 2040, 2045 et 2050 ; feuille Energie, taux d'incorporation de biométhane dans le réseau de gaz (ligne 100), mêmes années ; feuille Agriculture, baisse des émissions de la fermentation entérique par la sélection génétique (ligne 63), aux années 2020, 2030 et 2050, les autres étant vides
const YEARS_BY_SERIES: Readonly<Record<string, readonly string[]>> = {
  vp_gasoline_l_per_100km: ['2023', '2030', '2035', '2040', '2045', '2050'],
  vp_diesel_l_per_100km: ['2023', '2030', '2035', '2040', '2045', '2050'],
  vp_electric_kwh_per_100km: ['2023', '2030', '2035', '2040', '2045', '2050'],
  biofuel_gasoline_share: ['2023', '2030', '2035', '2040', '2045', '2050'],
  biomethane_share: ['2023', '2030', '2035', '2040', '2045', '2050'],
  genetic_selection_reduction: ['2020', '2030', '2050'],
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
      : err(invalidDataset({ dataset: sourceDataset, reason: 'unreadable', detail: `série ${series} inconnue` })),
  )
}

function checkCompleteness(trajectories: readonly Trajectory[]): Result<readonly Trajectory[], InvalidDataset> {
  const present = new Set(trajectories.map(({ series, year }) => `${series}:${year}`))
  const expected = Object.entries(YEARS_BY_SERIES).flatMap(([series, years]) =>
    years.map((year) => `${series}:${year}`),
  )
  const unexpected = trajectories.filter(({ series, year }) => !expected.includes(`${series}:${year}`))
  const missing = expected.filter((key) => !present.has(key))
  const problems = [
    ...missing.map((key) => `manque ${key}`),
    ...unexpected.map(({ series, year }) => `inattendu ${series}:${year}`),
  ]
  return problems.length === 0
    ? ok(trajectories)
    : err(invalidDataset({ dataset: sourceDataset, reason: 'empty_dataset', detail: problems.join(' ') }))
}

function buildNationalTrajectories(sourceCsv: string): Result<NationalTrajectoriesBuild, InvalidDataset> {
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

export { buildNationalTrajectories }
