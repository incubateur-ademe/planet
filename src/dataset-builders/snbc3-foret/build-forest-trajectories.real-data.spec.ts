import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createCsvDataSource } from '../../infrastructure/csv/csv-data-source.ts'
import { buildForestTrajectories } from './build-forest-trajectories.ts'
import { readForestSource } from './read-forest-sources.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

describe('buildForestTrajectories, hypothèses SNBC3 run 3', () => {
  const build = readForestSource(dataDirectory).andThen(buildForestTrajectories)._unsafeUnwrap()
  const rows = createCsvDataSource(dataDirectory).rows('snbc3-foret/trajectories')._unsafeUnwrap()
  const valueOf = (id: string) => rows.find((row) => row['trajectory_id'] === id)?.['value']

  it('reconstruit trajectories.csv à l’identique', () => {
    expect(build.csv).toBe(readFileSync(join(dataDirectory, 'snbc3-foret', 'trajectories.csv'), 'utf8'))
  })

  it('se charge par le chargeur CSV, contrôles d’empreinte et de total compris : 13 lignes', () => {
    expect(rows).toHaveLength(13)
  })

  it('donne un puits de −64,51 MtCO2e en 2024 et de −16,64 en 2050', () => {
    expect([valueOf('forest_sink_mtco2e:2024')?.slice(0, 6), valueOf('forest_sink_mtco2e:2050')?.slice(0, 6)]).toEqual([
      '-64.51',
      '-16.64',
    ])
  })

  it('donne des prélèvements de 78,88 MtCO2 en 2021 et une surface de forêt de 18 459,55 kha en 2020', () => {
    expect([valueOf('harvest_mtco2:2021'), valueOf('forest_area_kha:2020')?.slice(0, 8)]).toEqual(['78.88', '18459.55'])
  })
})
