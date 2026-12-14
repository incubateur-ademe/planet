import { describe, expect, it } from 'vitest'
import { territoryCodeSchema } from '../../../domain/territory.ts'
import { createTemporaryCsvDataSource } from '../../../testing/temporary-csv-data-source.ts'
import { readOrecInventory } from './read-orec-inventory.ts'

const dataSource = createTemporaryCsvDataSource({
  'orec-bouquet/residentiel': {
    keyColumn: 'code_epci',
    level: 'epci',
    rows: [{ code_epci: '200040715', emissions_tco2e: '297014.9683', annee: '2024', statut: 'provisoire', observatoire: 'ORCAE' }],
  },
})

const GRENOBLE = { level: 'epci', code: territoryCodeSchema.parse('200040715') } as const

describe('readOrecInventory', () => {
  it('lit l’inventaire publié, avec son année, son statut et son observatoire', () => {
    const inventory = readOrecInventory({ dataSource, territory: GRENOBLE, sector: 'residentiel' })._unsafeUnwrap()
    expect([inventory?.emissions.toFixed(), inventory?.year, inventory?.status, inventory?.observatory]).toEqual([
      '297014.9683',
      '2024',
      'provisoire',
      'ORCAE',
    ])
  })

  it('ne renvoie rien pour un EPCI que le bouquet ne publie pas', () => {
    const territory = { level: 'epci', code: territoryCodeSchema.parse('200000172') } as const
    expect(readOrecInventory({ dataSource, territory, sector: 'residentiel' })._unsafeUnwrap()).toBeUndefined()
  })

  it('transmet une autre erreur de lecture, comme une échelle qui n’est pas l’EPCI', () => {
    const territory = { level: 'region', code: territoryCodeSchema.parse('84') } as const
    expect(readOrecInventory({ dataSource, territory, sector: 'residentiel' })._unsafeUnwrapErr()).toMatchObject({
      reason: 'level_mismatch',
    })
  })
})
