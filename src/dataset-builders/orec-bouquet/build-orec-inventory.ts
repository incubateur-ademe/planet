import type BigNumber from 'bignumber.js'
import { groupBy } from 'es-toolkit'
import { Result, err } from 'neverthrow'
import { requireColumn } from '../../application/require-column.ts'
import { parseBigWithExponent, sum, toBig } from '../../domain/big-number.ts'
import { invalidDataset, type DataRow, type InvalidDataset } from '../../domain/data-source.ts'
import { parseCsvText } from '../../infrastructure/csv/parse-csv-text.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'
import { roundToLoaderPrecision } from '../round-to-loader-precision.ts'
import { toCsvText } from '../to-csv-text.ts'

type OrecInventoryBuild = {
  readonly csv: string
  readonly rowCount: number
  readonly totals: Readonly<Record<string, string>>
}

type IndicatorValue = {
  readonly code: string
  readonly year: string
  readonly indicator: string
  readonly tonnes: BigNumber
  readonly status: string
  readonly observatory: string
}

const sourceDataset = 'orec-bouquet/sources'

// Source : fiche de métadonnées du bouquet d'indicateurs communs Énergie-Climat des OREC (v2.5) : émissions en kteq CO2
const EXPECTED_UNIT = 'kteq CO2'

// Source : conversion des milliers de tonnes équivalent CO2 en tonnes
const TONNES_PER_KILOTONNE: BigNumber = toBig('1000')

// Source : code SIREN d'un EPCI, neuf chiffres ; le bouquet publie aussi un reliquat hors EPCI sous le code ZZZZZZZZZ
const EPCI_CODE = /^\d{9}$/

// Source : bouquet des OREC, colonne statut : une année dont un indicateur est provisoire est annoncée provisoire
const PROVISIONAL_STATUS = 'provisoire'

// Source : bouquet des OREC, colonne confidentiel : 0 pour une valeur publiable, 1 pour une valeur couverte par le secret statistique
const NOT_CONFIDENTIAL = '0'

// Source : data/orec-bouquet/manifest.json, colonnes des fichiers par secteur
const COLUMNS = ['code_epci', 'emissions_tco2e', 'annee', 'statut', 'observatoire'] as const

function toIndicatorValue(row: DataRow): Result<IndicatorValue, InvalidDataset> {
  return Result.combine([
    requireColumn({ dataset: sourceDataset, row, column: 'code_epci' }),
    requireColumn({ dataset: sourceDataset, row, column: 'annee_ref' }),
    requireColumn({ dataset: sourceDataset, row, column: 'id_indicateur' }),
    requireColumn({ dataset: sourceDataset, row, column: 'valeur' }),
    requireColumn({ dataset: sourceDataset, row, column: 'unite' }),
    requireColumn({ dataset: sourceDataset, row, column: 'statut' }),
    requireColumn({ dataset: sourceDataset, row, column: 'nom_observatoire' }),
  ]).andThen(([code, year, indicator, valueText, unit, status, observatory]) => {
    if (unit !== EXPECTED_UNIT) {
      return err(invalidDataset({ dataset: sourceDataset, reason: 'unreadable', detail: `unité ${unit} inattendue` }))
    }
    return parseBigWithExponent(valueText.replace(',', '.'))
      .map((kilotonnes) => ({ code, year, indicator, tonnes: kilotonnes.times(TONNES_PER_KILOTONNE), status, observatory }))
      .mapErr(() =>
        invalidDataset({ dataset: sourceDataset, reason: 'unreadable', detail: `valeur ${valueText} n’est pas un nombre` }),
      )
  })
}

function isPublished(row: DataRow): boolean {
  return row['confidentiel'] === NOT_CONFIDENTIAL && row['valeur'] !== '' && EPCI_CODE.test(String(row['code_epci']))
}

function latestCompleteYear({
  values,
  indicators,
}: {
  values: readonly IndicatorValue[]
  indicators: readonly string[]
}): readonly [string, readonly IndicatorValue[]] | undefined {
  const complete = Object.entries(groupBy(values, ({ year }) => year)).filter(([, yearValues]) =>
    indicators.every((indicator) => yearValues.some((value) => value.indicator === indicator)),
  )
  return complete.toSorted(([left], [right]) => right.localeCompare(left))[0]
}

function toOutputRow({
  code,
  year,
  yearValues,
}: {
  code: string
  year: string
  yearValues: readonly IndicatorValue[]
}): Result<readonly string[], InvalidDataset> {
  const statuses = [...new Set(yearValues.map(({ status }) => status))]
  const status = statuses.includes(PROVISIONAL_STATUS) ? PROVISIONAL_STATUS : statuses.join(' / ')
  const observatory = [...new Set(yearValues.map(({ observatory: name }) => name))].join(' / ')
  const total = sum(yearValues.map(({ tonnes }) => tonnes))
  return roundToLoaderPrecision({ dataset: sourceDataset, column: 'valeur', text: total.toFixed() }).map((emissions) => [
    code,
    emissions,
    year,
    status,
    observatory,
  ])
}

function buildOrecInventory({
  sourceCsv,
  indicators,
}: {
  sourceCsv: string
  indicators: readonly string[]
}): Result<OrecInventoryBuild, InvalidDataset> {
  return parseCsvText({ text: sourceCsv.replace(/^\uFEFF/, ''), delimiter: ';' })
    .mapErr(toInvalidDataset(sourceDataset))
    .map((rows) => rows.filter((row) => indicators.includes(String(row['id_indicateur'])) && isPublished(row)))
    .andThen((rows) => Result.combine(rows.map(toIndicatorValue)))
    .andThen((values) => {
      const latest = Object.entries(groupBy(values, ({ code }) => code)).flatMap(([code, epciValues]) => {
        const found = latestCompleteYear({ values: epciValues, indicators })
        return found === undefined ? [] : [{ code, year: found[0], yearValues: found[1] }]
      })
      if (latest.length === 0) {
        return err(invalidDataset({ dataset: sourceDataset, reason: 'empty_dataset', detail: 'aucun EPCI complet' }))
      }
      return Result.combine(latest.map(toOutputRow))
    })
    .andThen((rows) => {
      const sorted = rows.toSorted((left, right) => String(left[0]).localeCompare(String(right[0])))
      const totals = { emissions_tco2e: sum(sorted.map((row) => toBig(String(row[1])))).toFixed() }
      return toCsvText({ dataset: sourceDataset, columns: COLUMNS, rows: sorted }).map((csv) => ({
        csv,
        rowCount: sorted.length,
        totals,
      }))
    })
}

export { buildOrecInventory }
export type { OrecInventoryBuild }
