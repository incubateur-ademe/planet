import { Result, err, ok } from 'neverthrow'
import { match } from 'ts-pattern'
import { requireQuantityColumn } from '../require-column.ts'
import type { DepartementLookup } from '../estimate/estimation-context.ts'
import { sum } from '../../domain/big-number.ts'
import {
  missingData,
  type DataRow,
  type DataSource,
  type DataSourceError,
} from '../../domain/data-source.ts'
import type { ResidentialEnergyVector } from '../../domain/residential-heating-shares.ts'
import type { Level, Territory } from '../../domain/territory.ts'
import { quantity, type Fraction, type SquareMetres } from '../../domain/units.ts'
import { HOUSING_TYPES, type HousingSurface, type HousingType, type HousingTypeSurface } from '../../domain/housing-surface.ts'

const departementsDataset = 'residentiel-logements/logements-departement'

const epcisDataset = 'residentiel-logements/logements-epci-departement'

// Source : data/residentiel-logements/manifest.json : combustible des colonnes housing_m2_<type>_<combustible>_<période> pour chaque vecteur de consommation
const SURFACE_FUEL: Readonly<Record<ResidentialEnergyVector, string>> = {
  electricity: 'electricity',
  naturalGas: 'natural_gas',
  fuelOil: 'fuel_oil',
  liquefiedPetroleumGas: 'lpg',
  heat: 'heat_network',
}

// Source : documentation fonctionnelle PlanET (juin 2026), pp. 53-54 : rénovation à −35 % pour les maisons individuelles et les appartements d'avant 1971 ; les collectifs d'après 1971 rejoignent le niveau BBC rénovation (110 kWhEP/m²/an) ; data/residentiel-logements/manifest.json : types et périodes des colonnes de surface
const PERIODS_BY_TYPE: Readonly<Record<HousingType, { readonly column: string; readonly standard: readonly string[]; readonly bbc: readonly string[] }>> = {
  house: { column: 'house', standard: ['before_1971', '1971_to_2005', 'after_2005'], bbc: [] },
  privateApartment: { column: 'private_apartment', standard: ['before_1971'], bbc: ['1971_to_2005', 'after_2005'] },
  socialApartment: { column: 'social_apartment', standard: ['before_1971'], bbc: ['1971_to_2005', 'after_2005'] },
}

// Source : choix de conception, non validé : un territoire sans logement chauffé à ce combustible n'a aucune surface à rénover plutôt qu'une division par zéro
const NO_SURFACE_SHARE: Fraction = quantity<'Fraction'>('0')

function sumSurfaces({
  dataset,
  rows,
  fuel,
  column,
  periods,
}: {
  dataset: string
  rows: readonly DataRow[]
  fuel: string
  column: string
  periods: readonly string[]
}): Result<SquareMetres, DataSourceError> {
  return Result.combine(
    rows.flatMap((row) =>
      periods.map((period) =>
        requireQuantityColumn<'SquareMetres'>({
          dataset,
          row,
          column: `housing_m2_${column}_${fuel}_${period}`,
        }),
      ),
    ),
  ).map((surfaces) => quantity<'SquareMetres'>(sum(surfaces).toFixed()))
}

function shareOf({ surface, total }: { surface: SquareMetres; total: SquareMetres }): Fraction {
  return total.isZero() ? NO_SURFACE_SHARE : quantity<'Fraction'>(surface.dividedBy(total).toFixed())
}

function toHousingSurface({
  dataset,
  rows,
  vector,
}: {
  dataset: string
  rows: readonly DataRow[]
  vector: ResidentialEnergyVector
}): Result<HousingSurface, DataSourceError> {
  const fuel = SURFACE_FUEL[vector]
  return Result.combine(
    HOUSING_TYPES.map((type) => {
      const { column, standard, bbc } = PERIODS_BY_TYPE[type]
      return Result.combine([
        sumSurfaces({ dataset, rows, fuel, column, periods: standard }),
        sumSurfaces({ dataset, rows, fuel, column, periods: bbc }),
      ]).map(([standardSurface, bbcSurface]) => ({ type, standardSurface, bbcSurface }))
    }),
  ).map((entries) => {
    const total = quantity<'SquareMetres'>(
      sum(entries.flatMap(({ standardSurface, bbcSurface }) => [standardSurface, bbcSurface])).toFixed(),
    )
    const byType = Object.fromEntries(
      entries.map(({ type, standardSurface, bbcSurface }) => [
        type,
        { standardShare: shareOf({ surface: standardSurface, total }), bbcShare: shareOf({ surface: bbcSurface, total }) },
      ]),
    ) as Record<HousingType, HousingTypeSurface>
    return { total, byType }
  })
}

function toHousingSurfaces({
  dataset,
  rows,
}: {
  dataset: string
  rows: readonly DataRow[]
}): Result<Readonly<Record<ResidentialEnergyVector, HousingSurface>>, DataSourceError> {
  return Result.combine([
    toHousingSurface({ dataset, rows, vector: 'electricity' }),
    toHousingSurface({ dataset, rows, vector: 'naturalGas' }),
    toHousingSurface({ dataset, rows, vector: 'fuelOil' }),
    toHousingSurface({ dataset, rows, vector: 'liquefiedPetroleumGas' }),
    toHousingSurface({ dataset, rows, vector: 'heat' }),
  ]).map(([electricity, naturalGas, fuelOil, liquefiedPetroleumGas, heat]) => ({
    electricity,
    naturalGas,
    fuelOil,
    liquefiedPetroleumGas,
    heat,
  }))
}

function readDepartementRows({
  dataSource,
  departements,
}: {
  dataSource: DataSource
  departements: ReadonlySet<string>
}): Result<readonly DataRow[], DataSourceError> {
  return dataSource.rows(departementsDataset).andThen((rows) =>
    Result.combine(
      [...departements].map((departement) => {
        const found = rows.find((row) => row['code_departement'] === departement)
        return found === undefined
          ? err(missingData({ dataset: departementsDataset, key: departement }))
          : ok(found)
      }),
    ),
  )
}

function readRegionDepartements({
  communes,
  getDepartementByCommune,
}: {
  communes: readonly string[]
  getDepartementByCommune: DepartementLookup
}): Result<ReadonlySet<string>, DataSourceError> {
  return Result.combine(communes.map(getDepartementByCommune)).map(
    (departements) =>
      new Set(departements.filter((departement): departement is string => departement !== undefined)),
  )
}

function readEpciRows({
  dataSource,
  territory,
}: {
  dataSource: DataSource
  territory: Territory<'epci'>
}): Result<readonly DataRow[], DataSourceError> {
  return dataSource
    .rows(epcisDataset)
    .map((rows) => rows.filter((row) => row['code_epci'] === territory.code))
}

function readHousingSurfaces({
  dataSource,
  territory,
  communes,
  getDepartementByCommune,
}: {
  dataSource: DataSource
  territory: Territory<Level>
  communes: readonly string[]
  getDepartementByCommune: DepartementLookup
}): Result<Readonly<Record<ResidentialEnergyVector, HousingSurface>>, DataSourceError> {
  return match(territory)
    .with({ level: 'epci' }, (epci) =>
      readEpciRows({ dataSource, territory: epci }).andThen((rows) =>
        toHousingSurfaces({ dataset: epcisDataset, rows }),
      ),
    )
    .with({ level: 'departement' }, ({ code }) =>
      readDepartementRows({ dataSource, departements: new Set([code]) }).andThen((rows) =>
        toHousingSurfaces({ dataset: departementsDataset, rows }),
      ),
    )
    .with({ level: 'region' }, () =>
      readRegionDepartements({ communes, getDepartementByCommune })
        .andThen((departements) => readDepartementRows({ dataSource, departements }))
        .andThen((rows) => toHousingSurfaces({ dataset: departementsDataset, rows })),
    )
    .exhaustive()
}

export { readHousingSurfaces }
