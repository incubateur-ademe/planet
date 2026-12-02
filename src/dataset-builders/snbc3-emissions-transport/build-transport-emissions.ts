import { Result, err, ok } from 'neverthrow'
import { requireColumn } from '../../application/require-column.ts'
import { sum, toBig } from '../../domain/big-number.ts'
import { invalidDataset, type DataRow, type InvalidDataset } from '../../domain/data-source.ts'
import { parseCsvText } from '../../infrastructure/csv/parse-csv-text.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'
import { roundToLoaderPrecision } from '../round-to-loader-precision.ts'
import { toCsvText } from '../to-csv-text.ts'

type TransportEmissionsBuild = {
  readonly csv: string
  readonly rowCount: number
  readonly totals: Readonly<Record<string, string>>
}

type CategoryEmissions = {
  readonly category: string
  readonly year: string
  readonly value: string
}

const dataset = 'snbc3-emissions-transport/emissions'
const sourceDataset = 'snbc3-emissions-transport/sources/snbc3-emissions-transport-hexagone.csv'

// Source : data/snbc3-emissions-transport/manifest.json, colonnes de emissions.csv
const COLUMNS = ['category', 'year', 'value'] as const

// Source : outil ADEME de trajectoire GES de référence v2.3, configuration traj_supra : codes des sous-secteurs du transport de la SNBC3 (voitures domicile-travail et autres motifs, bus et cars, deux-roues, véhicules utilitaires légers, poids lourds, autres transports)
const CATEGORY_BY_CODE: Readonly<Record<string, string>> = {
  emi_mob_vp_domtra: 'voitures_domicile_travail',
  emi_mob_vp_autre: 'voitures_autres_motifs',
  emi_mob_vp_bus: 'bus_cars',
  emi_mob_vp_2roues: 'deux_roues',
  emi_fret_vul: 'vul',
  emi_fret_pl: 'poids_lourds',
  emi_tra_autres: 'non_routier',
}

function toCategoryEmissions(row: DataRow): Result<CategoryEmissions, InvalidDataset> {
  return Result.combine([
    requireColumn({ dataset: sourceDataset, row, column: 'code_traj_supra' }),
    requireColumn({ dataset: sourceDataset, row, column: 'annee' }),
    requireColumn({ dataset: sourceDataset, row, column: 'valeur' }),
  ]).andThen(([code, year, valueText]) => {
    const category = CATEGORY_BY_CODE[code]
    return category === undefined
      ? err(invalidDataset({ dataset: sourceDataset, reason: 'unreadable', detail: `code ${code} inconnu` }))
      : roundToLoaderPrecision({ dataset: sourceDataset, column: 'valeur', text: valueText }).map((value) => ({
          category,
          year,
          value,
        }))
  })
}

function checkCompleteness(emissions: readonly CategoryEmissions[]): Result<readonly CategoryEmissions[], InvalidDataset> {
  const present = emissions.map(({ category }) => category)
  const missing = Object.values(CATEGORY_BY_CODE).filter((category) => !present.includes(category))
  const duplicated = present.filter((category, index) => present.indexOf(category) !== index)
  const problems = [...missing.map((category) => `manque ${category}`), ...duplicated.map((category) => `doublon ${category}`)]
  return problems.length === 0
    ? ok(emissions)
    : err(invalidDataset({ dataset: sourceDataset, reason: 'empty_dataset', detail: problems.join(' ') }))
}

function buildTransportEmissions(sourceCsv: string): Result<TransportEmissionsBuild, InvalidDataset> {
  return parseCsvText({ text: sourceCsv, delimiter: ',' })
    .mapErr(toInvalidDataset(sourceDataset))
    .andThen((rows) => Result.combine(rows.map(toCategoryEmissions)))
    .andThen(checkCompleteness)
    .andThen((emissions) =>
      toCsvText({
        dataset,
        columns: COLUMNS,
        rows: emissions.map(({ category, year, value }) => [category, year, value]),
      }).map((csv) => ({
        csv,
        rowCount: emissions.length,
        totals: { value: sum(emissions.map(({ value }) => toBig(value))).toFixed() },
      })),
    )
}

export { buildTransportEmissions }
