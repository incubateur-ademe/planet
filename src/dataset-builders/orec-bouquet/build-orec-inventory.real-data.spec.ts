import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createCsvDataSource } from '../../infrastructure/csv/csv-data-source.ts'
import { buildOrecInventory } from './build-orec-inventory.ts'
import { OREC_INVENTORY_SECTORS } from './orec-inventory-sectors.ts'
import { readOrecInventorySource } from './read-orec-inventory-source.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

describe('buildOrecInventory, bouquet des observatoires régionaux, années 2021 à 2024', () => {
  it.each(OREC_INVENTORY_SECTORS)('reconstruit $file à l’identique', (sector) => {
    const build = readOrecInventorySource({ dataDirectory, sector })
      .andThen((sourceCsv) => buildOrecInventory({ sourceCsv, indicators: sector.indicators }))
      ._unsafeUnwrap()
    expect(build.csv).toBe(readFileSync(join(dataDirectory, 'orec-bouquet', sector.file), 'utf8'))
  })

  it.each([
    ['transports', 1022],
    ['residentiel', 1227],
    ['dechets', 939],
  ])('charge %s par le chargeur CSV, contrôles d’empreinte et de total compris : %i EPCI', (file, count) => {
    expect(createCsvDataSource(dataDirectory).rows(`orec-bouquet/${file}`)._unsafeUnwrap()).toHaveLength(count)
  })

  it('donne à Grenoble-Alpes Métropole 494 726 tCO2e de transport en 2024, selon l’ORCAE', () => {
    const rows = createCsvDataSource(dataDirectory).rows('orec-bouquet/transports')._unsafeUnwrap()
    const row = rows.find((candidate) => candidate['code_epci'] === '200040715')
    expect([row?.['emissions_tco2e']?.split('.')[0], row?.['annee'], row?.['observatoire']]).toEqual(['494726', '2024', 'ORCAE'])
  })
})
