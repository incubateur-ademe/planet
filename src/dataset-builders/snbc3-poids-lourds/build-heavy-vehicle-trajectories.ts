import { Result, err, ok } from 'neverthrow'
import { requireColumn } from '../../application/require-column.ts'
import { sum, toBig } from '../../domain/big-number.ts'
import { invalidDataset, type DataRow, type InvalidDataset } from '../../domain/data-source.ts'
import { parseCsvText } from '../../infrastructure/csv/parse-csv-text.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'
import { roundToLoaderPrecision } from '../round-to-loader-precision.ts'
import { toCsvText } from '../to-csv-text.ts'

type HeavyVehicleTrajectoriesBuild = {
  readonly csv: string
  readonly rowCount: number
  readonly totals: Readonly<Record<string, string>>
}

type Trajectory = {
  readonly series: string
  readonly year: string
  readonly value: string
}

const dataset = 'snbc3-poids-lourds/trajectories'
const sourceDataset = 'snbc3-poids-lourds/sources/snbc3-hypotheses-run3-poids-lourds.csv'

// Source : data/snbc3-poids-lourds/manifest.json, colonnes de trajectories.csv
const COLUMNS = ['trajectory_id', 'series', 'year', 'value'] as const

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports : parts du parc roulant des poids lourds (lignes 94 à 97), consommations moyennes réelles (lignes 163 à 166) et incorporation de biocarburants dans le diesel (ligne 234)
const FLEET_SHARE_SERIES = [
  'fleet_share_diesel',
  'fleet_share_gas',
  'fleet_share_electric',
  'fleet_share_hydrogen',
] as const

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports, lignes 163 à 166 et 234
const OTHER_SERIES = [
  'consumption_diesel',
  'consumption_gas',
  'consumption_electric',
  'consumption_hydrogen',
  'biofuel_incorporation_diesel',
] as const

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports, colonnes F à K : 2023, 2030, 2035, 2040, 2045 et 2050
const YEARS = ['2023', '2030', '2035', '2040', '2045', '2050'] as const

// Source : choix de conception, non validé : tolérance sur la somme des parts du parc, qui valent 1 dans la feuille à l'arrondi du tableur près
const FLEET_SHARE_TOLERANCE = toBig('0.000000001')

const knownSeries: readonly string[] = [...FLEET_SHARE_SERIES, ...OTHER_SERIES]

function toTrajectory(row: DataRow): Result<Trajectory, InvalidDataset> {
  return Result.combine([
    requireColumn({ dataset: sourceDataset, row, column: 'serie' }),
    requireColumn({ dataset: sourceDataset, row, column: 'annee' }),
    requireColumn({ dataset: sourceDataset, row, column: 'valeur' }),
  ]).andThen(([series, year, valueText]) =>
    knownSeries.includes(series)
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
  const missing = knownSeries.flatMap((series) =>
    YEARS.filter((year) => !present.has(`${series}:${year}`)).map((year) => `${series}:${year}`),
  )
  return missing.length === 0
    ? ok(trajectories)
    : err(invalidDataset({ dataset: sourceDataset, reason: 'empty_dataset', detail: `manque ${missing.join(' ')}` }))
}

function checkFleetShares(trajectories: readonly Trajectory[]): Result<readonly Trajectory[], InvalidDataset> {
  const offending = YEARS.filter((year) => {
    const shares = trajectories
      .filter(({ series, year: trajectoryYear }) => trajectoryYear === year && FLEET_SHARE_SERIES.some((name) => name === series))
      .map(({ value }) => toBig(value))
    const gap = sum(shares).minus(1)
    return gap.abs().isGreaterThan(FLEET_SHARE_TOLERANCE)
  })
  return offending.length === 0
    ? ok(trajectories)
    : err(
        invalidDataset({
          dataset: sourceDataset,
          reason: 'control_total_mismatch',
          detail: `les parts du parc ne font pas 1 dans ${offending.join(' ')}`,
        }),
      )
}

function buildHeavyVehicleTrajectories(sourceCsv: string): Result<HeavyVehicleTrajectoriesBuild, InvalidDataset> {
  return parseCsvText({ text: sourceCsv, delimiter: ',' })
    .mapErr(toInvalidDataset(sourceDataset))
    .andThen((rows) => Result.combine(rows.map(toTrajectory)))
    .andThen(checkCompleteness)
    .andThen(checkFleetShares)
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

export { buildHeavyVehicleTrajectories }
