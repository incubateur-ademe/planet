import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createCsvDataSource } from '../../infrastructure/csv/csv-data-source.ts'
import { buildHeavyVehicleTrajectories } from './build-heavy-vehicle-trajectories.ts'
import { readHeavyVehicleSource } from './read-heavy-vehicle-sources.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

describe('buildHeavyVehicleTrajectories, hypothèses SNBC3 run 3', () => {
  const build = readHeavyVehicleSource(dataDirectory).andThen(buildHeavyVehicleTrajectories)._unsafeUnwrap()

  it('reconstruit trajectories.csv à l’identique', () => {
    expect(build.csv).toBe(readFileSync(join(dataDirectory, 'snbc3-poids-lourds', 'trajectories.csv'), 'utf8'))
  })

  it('compte 54 lignes', () => {
    expect(build.rowCount).toBe(54)
  })

  it('se charge par le chargeur CSV, contrôles d’empreinte et de total compris', () => {
    expect(createCsvDataSource(dataDirectory).rows('snbc3-poids-lourds/trajectories')._unsafeUnwrap()).toHaveLength(54)
  })

  it('donne le diesel à 32,1 L/100 km en 2023 et 100 % de biocarburant en 2050', () => {
    const rows = createCsvDataSource(dataDirectory).rows('snbc3-poids-lourds/trajectories')._unsafeUnwrap()
    const valueOf = (id: string) => rows.find((row) => row['trajectory_id'] === id)?.['value']
    expect([valueOf('consumption_diesel:2023')?.slice(0, 4), valueOf('biofuel_incorporation_diesel:2050')]).toEqual(['32.0', '1'])
  })
})
