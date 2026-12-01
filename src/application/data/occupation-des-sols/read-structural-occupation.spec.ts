import { describe, expect, it } from 'vitest'
import type { DataRow } from '../../../domain/data-source.ts'
import { territoryCodeSchema } from '../../../domain/territory.ts'
import { createTemporaryCsvDataSource } from '../../../testing/temporary-csv-data-source.ts'
import { readNationalForestHectares, readStructuralOccupation } from './read-structural-occupation.ts'

const SURFACES: DataRow = {
  code_region: '84',
  cropland_ha: '100',
  wooded_grassland_ha: '10',
  herbaceous_grassland_ha: '20',
  shrub_grassland_ha: '10',
  forest_mixed_ha: '40',
  forest_broadleaf_ha: '20',
  forest_conifer_ha: '5',
  forest_poplar_ha: '1',
}

const FACTORS: DataRow = {
  code_region: '84',
  cropland_to_artificial_impervious: '-50',
  wooded_grassland_to_artificial_impervious: '-100',
  herbaceous_grassland_to_artificial_impervious: '-80',
  shrub_grassland_to_artificial_impervious: '-90',
  forest_mixed_to_artificial_impervious: '-200',
  forest_broadleaf_to_artificial_impervious: '-300',
  forest_conifer_to_artificial_impervious: '-250',
  forest_poplar_to_artificial_impervious: '-150',
  wetland_to_wooded_grassland: '40',
  wetland_to_herbaceous_grassland: '-30',
  wetland_to_shrub_grassland: '-10',
  wooded_grassland_to_cropland: '-300',
  herbaceous_grassland_to_cropland: '-100',
  shrub_grassland_to_cropland: '-200',
}

const OTHER_REGION_SURFACES: DataRow = { ...SURFACES, code_region: '11', forest_mixed_ha: '10', forest_broadleaf_ha: '0', forest_conifer_ha: '0', forest_poplar_ha: '0' }

const dataSource = createTemporaryCsvDataSource({
  'occupation-des-sols/regions-surfaces': { keyColumn: 'code_region', level: 'region', rows: [SURFACES, OTHER_REGION_SURFACES] },
  'occupation-des-sols/regions-facteurs': { keyColumn: 'code_region', level: 'region', rows: [FACTORS] },
})

const territory = { level: 'region' as const, code: territoryCodeSchema.parse('84') }

describe('readStructuralOccupation', () => {
  it('lit les surfaces de culture, de prairie et de forêt du territoire', () => {
    const { areas } = readStructuralOccupation({ dataSource, territory })._unsafeUnwrap()
    expect([
      areas.cropland.toFixed(),
      areas.woodedGrassland.toFixed(),
      areas.forestMixed.toFixed(),
      areas.forestPoplar.toFixed(),
    ]).toEqual(['100', '10', '40', '1'])
  })

  it('lit les flux vers l’artificialisation, des zones humides vers les prairies et des prairies vers les cultures', () => {
    const { factors } = readStructuralOccupation({ dataSource, territory })._unsafeUnwrap()
    expect([
      factors.toArtificial.cropland.toFixed(),
      factors.toArtificial.forestPoplar.toFixed(),
      factors.wetlandToGrassland.herbaceous.toFixed(),
      factors.grasslandToCropland.shrub.toFixed(),
    ]).toEqual(['-50', '-150', '-30', '-200'])
  })

  it('totalise les quatre types de forêt du territoire : 40 + 20 + 5 + 1 = 66 ha', () => {
    expect(readStructuralOccupation({ dataSource, territory })._unsafeUnwrap().forestHectares.toFixed()).toBe('66')
  })

  it('refuse un territoire absent des données', () => {
    const unknown = { level: 'region' as const, code: territoryCodeSchema.parse('99') }
    expect(readStructuralOccupation({ dataSource, territory: unknown })._unsafeUnwrapErr()).toMatchObject({
      kind: 'missing_data',
    })
  })
})

describe('readNationalForestHectares', () => {
  it('somme la forêt de toutes les régions : 66 + 10 = 76 ha', () => {
    expect(readNationalForestHectares(dataSource)._unsafeUnwrap().toFixed()).toBe('76')
  })

  it('refuse un jeu absent', () => {
    const empty = createTemporaryCsvDataSource({
      'occupation-des-sols/regions-facteurs': { keyColumn: 'code_region', level: 'region', rows: [FACTORS] },
    })
    expect(readNationalForestHectares(empty)._unsafeUnwrapErr()).toMatchObject({ kind: 'invalid_dataset' })
  })
})
