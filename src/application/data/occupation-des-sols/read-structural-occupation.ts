import { Result } from 'neverthrow'
import { requireQuantityColumn } from '../../require-column.ts'
import { sum } from '../../../domain/big-number.ts'
import type { DataRow, DataSource, DataSourceError } from '../../../domain/data-source.ts'
import type { Level, Territory } from '../../../domain/territory.ts'
import type { Hectares } from '../../../domain/units.ts'
import type { ConversionAreas, InverseConversionFactors } from '../../../domain/utcatf-evolution.ts'

type StructuralOccupation = {
  readonly areas: ConversionAreas
  readonly forestHectares: Hectares
  readonly factors: InverseConversionFactors
}

const areasDatasets: Readonly<Record<Level, string>> = {
  region: 'occupation-des-sols/regions-surfaces',
  departement: 'occupation-des-sols/departements-surfaces',
  epci: 'occupation-des-sols/epcis-surfaces',
}

const factorsDatasets: Readonly<Record<Level, string>> = {
  region: 'occupation-des-sols/regions-facteurs',
  departement: 'occupation-des-sols/departements-facteurs',
  epci: 'occupation-des-sols/epcis-facteurs',
}

const regionAreasDataset = areasDatasets.region

// Source : data/occupation-des-sols/manifest.json : les quatre colonnes de surface de forêt
const FOREST_COLUMNS = ['forest_mixed_ha', 'forest_broadleaf_ha', 'forest_conifer_ha', 'forest_poplar_ha'] as const

function readHectares({ dataset, row, column }: { dataset: string; row: DataRow; column: string }) {
  return requireQuantityColumn<'Hectares'>({ dataset, row, column })
}

function readFactor({ dataset, row, column }: { dataset: string; row: DataRow; column: string }) {
  return requireQuantityColumn<'TCo2ePerHectare'>({ dataset, row, column })
}

function toAreas({ dataset, row }: { dataset: string; row: DataRow }): Result<ConversionAreas, DataSourceError> {
  return Result.combine([
    readHectares({ dataset, row, column: 'cropland_ha' }),
    readHectares({ dataset, row, column: 'wooded_grassland_ha' }),
    readHectares({ dataset, row, column: 'herbaceous_grassland_ha' }),
    readHectares({ dataset, row, column: 'shrub_grassland_ha' }),
    readHectares({ dataset, row, column: 'forest_mixed_ha' }),
    readHectares({ dataset, row, column: 'forest_broadleaf_ha' }),
    readHectares({ dataset, row, column: 'forest_conifer_ha' }),
    readHectares({ dataset, row, column: 'forest_poplar_ha' }),
  ]).map(
    ([
      cropland,
      woodedGrassland,
      herbaceousGrassland,
      shrubGrassland,
      forestMixed,
      forestBroadleaf,
      forestConifer,
      forestPoplar,
    ]) => ({
      cropland,
      woodedGrassland,
      herbaceousGrassland,
      shrubGrassland,
      forestMixed,
      forestBroadleaf,
      forestConifer,
      forestPoplar,
    }),
  )
}

function toFactors({
  dataset,
  row,
}: {
  dataset: string
  row: DataRow
}): Result<InverseConversionFactors, DataSourceError> {
  const read = (column: string) => readFactor({ dataset, row, column })
  return Result.combine([
    Result.combine([
      read('cropland_to_artificial_impervious'),
      read('wooded_grassland_to_artificial_impervious'),
      read('herbaceous_grassland_to_artificial_impervious'),
      read('shrub_grassland_to_artificial_impervious'),
      read('forest_mixed_to_artificial_impervious'),
      read('forest_broadleaf_to_artificial_impervious'),
      read('forest_conifer_to_artificial_impervious'),
      read('forest_poplar_to_artificial_impervious'),
    ]),
    Result.combine([
      read('wetland_to_wooded_grassland'),
      read('wetland_to_herbaceous_grassland'),
      read('wetland_to_shrub_grassland'),
    ]),
    Result.combine([
      read('wooded_grassland_to_cropland'),
      read('herbaceous_grassland_to_cropland'),
      read('shrub_grassland_to_cropland'),
    ]),
  ]).map(
    ([
      [
        croplandToArtificial,
        woodedToArtificial,
        herbaceousToArtificial,
        shrubToArtificial,
        mixedToArtificial,
        broadleafToArtificial,
        coniferToArtificial,
        poplarToArtificial,
      ],
      [wetlandToWooded, wetlandToHerbaceous, wetlandToShrub],
      [woodedToCropland, herbaceousToCropland, shrubToCropland],
    ]) => ({
      toArtificial: {
        cropland: croplandToArtificial,
        woodedGrassland: woodedToArtificial,
        herbaceousGrassland: herbaceousToArtificial,
        shrubGrassland: shrubToArtificial,
        forestMixed: mixedToArtificial,
        forestBroadleaf: broadleafToArtificial,
        forestConifer: coniferToArtificial,
        forestPoplar: poplarToArtificial,
      },
      wetlandToGrassland: { wooded: wetlandToWooded, herbaceous: wetlandToHerbaceous, shrub: wetlandToShrub },
      grasslandToCropland: { wooded: woodedToCropland, herbaceous: herbaceousToCropland, shrub: shrubToCropland },
    }),
  )
}

function readForestHectares({
  dataset,
  row,
}: {
  dataset: string
  row: DataRow
}): Result<Hectares, DataSourceError> {
  return Result.combine(FOREST_COLUMNS.map((column) => readHectares({ dataset, row, column }))).map(
    (hectares) => sum(hectares) as Hectares,
  )
}

function readStructuralOccupation({
  dataSource,
  territory,
}: {
  dataSource: DataSource
  territory: Territory<Level>
}): Result<StructuralOccupation, DataSourceError> {
  const areasDataset = areasDatasets[territory.level]
  const factorsDataset = factorsDatasets[territory.level]
  return Result.combine([
    dataSource.row(areasDataset, territory).andThen((row) =>
      Result.combine([toAreas({ dataset: areasDataset, row }), readForestHectares({ dataset: areasDataset, row })]),
    ),
    dataSource.row(factorsDataset, territory).andThen((row) => toFactors({ dataset: factorsDataset, row })),
  ]).map(([[areas, forestHectares], factors]) => ({ areas, forestHectares, factors }))
}

function readNationalForestHectares(dataSource: DataSource): Result<Hectares, DataSourceError> {
  return dataSource
    .rows(regionAreasDataset)
    .andThen((rows) =>
      Result.combine(rows.map((row) => readForestHectares({ dataset: regionAreasDataset, row }))),
    )
    .map((regionForests) => sum(regionForests) as Hectares)
}

export { readNationalForestHectares, readStructuralOccupation }
export type { StructuralOccupation }
