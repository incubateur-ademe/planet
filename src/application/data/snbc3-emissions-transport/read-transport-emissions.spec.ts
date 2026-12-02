import { describe, expect, it } from 'vitest'
import { createTemporaryCsvDataSource } from '../../../testing/temporary-csv-data-source.ts'
import { readTransportEmissions } from './read-transport-emissions.ts'

const dataSource = createTemporaryCsvDataSource({
  'snbc3-emissions-transport/emissions': {
    keyColumn: 'category',
    rows: [
      { category: 'voitures_autres_motifs', year: '2023', value: '36' },
      { category: 'deux_roues', year: '2023', value: '1.5' },
    ],
  },
})

describe('readTransportEmissions', () => {
  it('lit les émissions des catégories demandées', () => {
    const emissions = readTransportEmissions({ dataSource, categories: ['voitures_autres_motifs', 'deux_roues'] })._unsafeUnwrap()
    expect([emissions.voitures_autres_motifs.toFixed(), emissions.deux_roues.toFixed()]).toEqual(['36', '1.5'])
  })

  it('signale une catégorie absente du jeu', () => {
    expect(readTransportEmissions({ dataSource, categories: ['bus_cars'] })._unsafeUnwrapErr()).toMatchObject({
      reason: 'empty_dataset',
      detail: 'manque bus_cars',
    })
  })
})
