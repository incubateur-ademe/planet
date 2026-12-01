import { describe, expect, it } from 'vitest'
import { buildNationalTrajectories } from './build-national-trajectories.ts'

const SIX_YEARS = ['2023', '2030', '2035', '2040', '2045', '2050']

const VALID_ROWS = [
  ...SIX_YEARS.map((year) => `vp_gasoline_l_per_100km,${year},6,L_par_100km,Transports,129`),
  ...SIX_YEARS.map((year) => `vp_diesel_l_per_100km,${year},5,L_par_100km,Transports,130`),
  ...SIX_YEARS.map((year) => `vp_electric_kwh_per_100km,${year},17,kWh_par_100km,Transports,131`),
  ...SIX_YEARS.map((year) => `biofuel_gasoline_share,${year},0.1,part,Transports,233`),
  ...SIX_YEARS.map((year) => `biomethane_share,${year},0.03,part,Energie,100`),
  ...['2020', '2030', '2050'].map((year) => `genetic_selection_reduction,${year},-0.05,part,Agriculture,63`),
]

function source(rows: readonly string[] = VALID_ROWS): string {
  return ['serie,annee,valeur,unite,feuille,ligne', ...rows].join('\n') + '\n'
}

describe('buildNationalTrajectories', () => {
  it('écrit une ligne par série et par année, avec une clé série:année', () => {
    const lines = buildNationalTrajectories(source())._unsafeUnwrap().csv.trim().split('\n')
    expect([lines[0], lines[1], lines.length]).toEqual([
      'trajectory_id,series,year,value',
      'vp_gasoline_l_per_100km:2023,vp_gasoline_l_per_100km,2023,6',
      34,
    ])
  })

  it('compte 33 lignes : cinq séries de six années et une de trois', () => {
    expect(buildNationalTrajectories(source())._unsafeUnwrap().rowCount).toBe(33)
  })

  it('refuse une année absente d’une série', () => {
    const rows = VALID_ROWS.filter((row) => row !== 'biomethane_share,2035,0.03,part,Energie,100')
    expect(buildNationalTrajectories(source(rows))._unsafeUnwrapErr()).toMatchObject({
      reason: 'empty_dataset',
      detail: 'manque biomethane_share:2035',
    })
  })

  it('refuse une année que la feuille ne donne pas : la sélection génétique de 2035 est vide', () => {
    const rows = [...VALID_ROWS, 'genetic_selection_reduction,2035,-0.02,part,Agriculture,63']
    expect(buildNationalTrajectories(source(rows))._unsafeUnwrapErr()).toMatchObject({
      reason: 'empty_dataset',
      detail: 'inattendu genetic_selection_reduction:2035',
    })
  })

  it('refuse une série inconnue', () => {
    expect(buildNationalTrajectories(source([...VALID_ROWS, 'gaz,2030,1,u,E,1']))._unsafeUnwrapErr()).toMatchObject({
      reason: 'unreadable',
    })
  })

  it('refuse une valeur qui n’est pas un nombre', () => {
    const rows = ['biomethane_share,2023,abc,part,Energie,100', ...VALID_ROWS.filter((row) => !row.startsWith('biomethane_share,2023'))]
    expect(buildNationalTrajectories(source(rows))._unsafeUnwrapErr()).toMatchObject({ reason: 'unreadable' })
  })

  it('écrit en décimal une valeur en notation scientifique du classeur : 9.5E-2 devient 0.095', () => {
    const rows = ['biofuel_gasoline_share,2023,9.5000000000000001E-2,part,Transports,233', ...VALID_ROWS.filter((row) => !row.startsWith('biofuel_gasoline_share,2023'))]
    expect(buildNationalTrajectories(source(rows))._unsafeUnwrap().csv).toContain(
      'biofuel_gasoline_share:2023,biofuel_gasoline_share,2023,0.095\n',
    )
  })
})
