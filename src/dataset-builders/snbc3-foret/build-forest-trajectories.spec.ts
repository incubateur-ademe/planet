import { describe, expect, it } from 'vitest'
import { buildForestTrajectories } from './build-forest-trajectories.ts'

const VALID_ROWS = [
  ...['2024', '2030', '2035', '2040', '2045', '2050'].map((year) => `forest_sink_mtco2e,${year},-30,MtCO2e_par_an,119`),
  ...['2021', '2030', '2040', '2050'].map((year) => `harvest_mtco2,${year},80,MtCO2_par_an,30`),
  ...['2020', '2030', '2050'].map((year) => `forest_area_kha,${year},18000,kha,41`),
]

function source(rows: readonly string[] = VALID_ROWS): string {
  return ['serie,annee,valeur,unite,ligne_feuille_utcatf', ...rows].join('\n') + '\n'
}

describe('buildForestTrajectories', () => {
  it('écrit une ligne par série et par année, avec une clé série:année', () => {
    const build = buildForestTrajectories(source())._unsafeUnwrap()
    const lines = build.csv.trim().split('\n')
    expect([lines[0], lines[1], lines.length]).toEqual([
      'trajectory_id,series,year,value',
      'forest_sink_mtco2e:2024,forest_sink_mtco2e,2024,-30',
      14,
    ])
  })

  it('compte 13 lignes : 6 années de puits, 4 de prélèvements et 3 de surface', () => {
    expect(buildForestTrajectories(source())._unsafeUnwrap().rowCount).toBe(13)
  })

  it('refuse une année absente d’une série', () => {
    const rows = VALID_ROWS.filter((row) => row !== 'harvest_mtco2,2030,80,MtCO2_par_an,30')
    expect(buildForestTrajectories(source(rows))._unsafeUnwrapErr()).toMatchObject({
      reason: 'empty_dataset',
      detail: 'missing harvest_mtco2:2030',
    })
  })

  it('refuse une année que la feuille ne donne pas : les prélèvements de 2035 sont vides', () => {
    const rows = [...VALID_ROWS, 'harvest_mtco2,2035,80,MtCO2_par_an,30']
    expect(buildForestTrajectories(source(rows))._unsafeUnwrapErr()).toMatchObject({
      reason: 'empty_dataset',
      detail: 'unexpected harvest_mtco2:2035',
    })
  })

  it('refuse une série inconnue', () => {
    expect(buildForestTrajectories(source([...VALID_ROWS, 'foret,2030,1,u,1']))._unsafeUnwrapErr()).toMatchObject({
      reason: 'unreadable',
    })
  })

  it('refuse une valeur qui n’est pas un nombre', () => {
    const rows = ['forest_area_kha,2020,abc,kha,41', ...VALID_ROWS.filter((row) => !row.startsWith('forest_area_kha,2020'))]
    expect(buildForestTrajectories(source(rows))._unsafeUnwrapErr()).toMatchObject({ reason: 'unreadable' })
  })

  it('arrondit à 12 décimales, la précision du chargeur', () => {
    const rows = ['forest_area_kha,2020,18459.5515588460481234,kha,41', ...VALID_ROWS.filter((row) => !row.startsWith('forest_area_kha,2020'))]
    expect(buildForestTrajectories(source(rows))._unsafeUnwrap().csv).toContain(
      'forest_area_kha:2020,forest_area_kha,2020,18459.551558846048\n',
    )
  })
})
