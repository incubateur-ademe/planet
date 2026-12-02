import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createCsvDataSource } from '../../infrastructure/csv/csv-data-source.ts'
import { buildTransportEmissions } from './build-transport-emissions.ts'
import { readTransportEmissionsSource } from './read-transport-emissions-source.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

describe('buildTransportEmissions, émissions du transport de la SNBC3 en 2023', () => {
  const build = readTransportEmissionsSource(dataDirectory).andThen(buildTransportEmissions)._unsafeUnwrap()
  const rows = createCsvDataSource(dataDirectory).rows('snbc3-emissions-transport/emissions')._unsafeUnwrap()
  const valueOf = (category: string) => rows.find((row) => row['category'] === category)?.['value']

  it('reconstruit emissions.csv à l’identique', () => {
    expect(build.csv).toBe(readFileSync(join(dataDirectory, 'snbc3-emissions-transport', 'emissions.csv'), 'utf8'))
  })

  it('se charge par le chargeur CSV, contrôles d’empreinte et de total compris : 7 lignes', () => {
    expect(rows).toHaveLength(7)
  })

  it('donne 36,42 MtCO2e pour les voitures hors domicile-travail et 6,63 pour le non routier', () => {
    expect([valueOf('voitures_autres_motifs')?.slice(0, 5), valueOf('non_routier')?.slice(0, 4)]).toEqual(['36.42', '6.63'])
  })
})
