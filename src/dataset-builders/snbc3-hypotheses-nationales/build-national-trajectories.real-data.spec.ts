import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createCsvDataSource } from '../../infrastructure/csv/csv-data-source.ts'
import { buildNationalTrajectories } from './build-national-trajectories.ts'
import { readNationalSource } from './read-national-sources.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

describe('buildNationalTrajectories, hypothèses SNBC3 run 3', () => {
  const build = readNationalSource(dataDirectory).andThen(buildNationalTrajectories)._unsafeUnwrap()
  const rows = createCsvDataSource(dataDirectory).rows('snbc3-hypotheses-nationales/trajectories')._unsafeUnwrap()
  const valueOf = (id: string) => rows.find((row) => row['trajectory_id'] === id)?.['value']

  it('reconstruit trajectories.csv à l’identique', () => {
    expect(build.csv).toBe(
      readFileSync(join(dataDirectory, 'snbc3-hypotheses-nationales', 'trajectories.csv'), 'utf8'),
    )
  })

  it('se charge par le chargeur CSV, contrôles d’empreinte et de total compris : 33 lignes', () => {
    expect(rows).toHaveLength(33)
  })

  it('donne une consommation d’essence de 6,74 L par 100 km en 2023 et de 5,2 en 2050', () => {
    expect([valueOf('vp_gasoline_l_per_100km:2023')?.slice(0, 4), valueOf('vp_gasoline_l_per_100km:2050')?.slice(0, 3)]).toEqual([
      '6.74',
      '5.2',
    ])
  })

  it('donne 3 % de biométhane en 2023 et 95 % en 2050, 9,5 % de biocarburant dans l’essence en 2023', () => {
    expect([valueOf('biomethane_share:2023'), valueOf('biomethane_share:2050'), valueOf('biofuel_gasoline_share:2023')]).toEqual([
      '0.03',
      '0.95',
      '0.095',
    ])
  })

  it('donne une sélection génétique de 0 en 2030 et de −5 % en 2050', () => {
    expect([valueOf('genetic_selection_reduction:2030'), valueOf('genetic_selection_reduction:2050')]).toEqual([
      '0',
      '-0.05',
    ])
  })
})
