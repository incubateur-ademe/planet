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

  it('se charge par le chargeur CSV, contrôles d’empreinte et de total compris : 27 lignes', () => {
    expect(rows).toHaveLength(27)
  })

  it('donne une consommation des voitures thermiques de 59,53 kWh par 100 km en 2023 et de 46,42 en 2050', () => {
    expect([valueOf('vp_thermal_kwh_per_100km:2023')?.slice(0, 5), valueOf('vp_thermal_kwh_per_100km:2050')?.slice(0, 5)]).toEqual([
      '59.53',
      '46.42',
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
