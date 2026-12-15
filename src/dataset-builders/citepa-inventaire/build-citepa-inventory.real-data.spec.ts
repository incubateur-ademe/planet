import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createCsvDataSource } from '../../infrastructure/csv/csv-data-source.ts'
import { buildCitepaInventory } from './build-citepa-inventory.ts'
import { CITEPA_INVENTORY_LEVELS } from './citepa-inventory-levels.ts'
import { readCitepaInventorySource } from './read-citepa-inventory-source.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

describe('buildCitepaInventory, inventaire territorialisé du CITEPA en 2021', () => {
  it.each(CITEPA_INVENTORY_LEVELS)('reconstruit $file à l’identique', (level) => {
    const build = readCitepaInventorySource({ dataDirectory, level })
      .andThen((sourceCsv) =>
        buildCitepaInventory({ sourceCsv, sourceCodeColumn: level.sourceCodeColumn, codeColumn: level.codeColumn }),
      )
      ._unsafeUnwrap()
    expect(build.csv).toBe(readFileSync(join(dataDirectory, 'citepa-inventaire', level.file), 'utf8'))
  })

  it.each([
    ['regions', 17],
    ['departements', 100],
    ['epcis', 1249],
  ])('charge %s par le chargeur CSV, contrôles d’empreinte et de totaux compris : %i lignes', (file, count) => {
    const rows = createCsvDataSource(dataDirectory).rows(`citepa-inventaire/${file}`)._unsafeUnwrap()
    expect(rows).toHaveLength(count)
  })

  it('donne à la région 84 en 2021 16,67 MtCO2e de transport, 6,45 de résidentiel, 2,51 de déchets et 7,89 d’agriculture', () => {
    const rows = createCsvDataSource(dataDirectory).rows('citepa-inventaire/regions')._unsafeUnwrap()
    const row = rows.find((candidate) => candidate['code_region'] === '84')
    expect([row?.['transports_tco2e'], row?.['residentiel_tco2e'], row?.['dechets_tco2e'], row?.['agriculture_tco2e']].map((value) => value?.replace('.', '').slice(0, 3))).toEqual([
      '166',
      '644',
      '250',
      '789',
    ])
  })
})
