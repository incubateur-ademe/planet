import { describe, expect, it } from 'vitest'
import { buildCitepaInventory } from './build-citepa-inventory.ts'

const HEADER = 'date_mesure,geocode_region,libelle_region,secteur,valeur'

function source(rows: readonly string[]): string {
  return [HEADER, ...rows].join('\n') + '\n'
}

const REGION_84_2021 = [
  '2021-01-01,84,Auvergne-Rhône-Alpes,Transports,1000.5',
  '2021-01-01,84,Auvergne-Rhône-Alpes,Résidentiel,200',
  '2021-01-01,84,Auvergne-Rhône-Alpes,Déchets,30',
  '2021-01-01,84,Auvergne-Rhône-Alpes,Agriculture,999',
]

const LEVEL = { sourceCodeColumn: 'geocode_region', codeColumn: 'code_region' } as const

describe('buildCitepaInventory', () => {
  it('écrit une ligne par territoire pour 2021, avec le transport, le résidentiel, les déchets et l’agriculture', () => {
    const build = buildCitepaInventory({ ...LEVEL, sourceCsv: source(REGION_84_2021) })._unsafeUnwrap()
    expect(build.csv).toBe('code_region,transports_tco2e,residentiel_tco2e,dechets_tco2e,agriculture_tco2e\n84,1000.5,200,30,999\n')
  })

  it('ignore les autres années', () => {
    const rows = [...REGION_84_2021, '2018-01-01,84,Auvergne-Rhône-Alpes,Transports,5']
    expect(buildCitepaInventory({ ...LEVEL, sourceCsv: source(rows) })._unsafeUnwrap().rowCount).toBe(1)
  })

  it('totalise chaque secteur', () => {
    const rows = [
      ...REGION_84_2021,
      '2021-01-01,11,Île-de-France,Transports,1',
      '2021-01-01,11,Île-de-France,Résidentiel,2',
      '2021-01-01,11,Île-de-France,Déchets,3',
      '2021-01-01,11,Île-de-France,Agriculture,4',
    ]
    expect(buildCitepaInventory({ ...LEVEL, sourceCsv: source(rows) })._unsafeUnwrap().totals).toEqual({
      transports_tco2e: '1001.5',
      residentiel_tco2e: '202',
      dechets_tco2e: '33',
      agriculture_tco2e: '1003',
    })
  })

  it('lit un libellé entre guillemets qui contient une virgule', () => {
    const rows = REGION_84_2021.map((row) => row.replace('Auvergne-Rhône-Alpes', '"Auvergne, Rhône-Alpes"'))
    expect(buildCitepaInventory({ ...LEVEL, sourceCsv: source(rows) })._unsafeUnwrap().rowCount).toBe(1)
  })

  it('refuse un territoire auquel manque un secteur', () => {
    const rows = REGION_84_2021.filter((row) => !row.includes('Déchets'))
    expect(buildCitepaInventory({ ...LEVEL, sourceCsv: source(rows) })._unsafeUnwrapErr()).toMatchObject({
      reason: 'empty_dataset',
      detail: 'manque 84 Déchets',
    })
  })

  it('refuse un secteur en double pour un territoire', () => {
    const rows = [...REGION_84_2021, '2021-01-01,84,Auvergne-Rhône-Alpes,Déchets,1']
    expect(buildCitepaInventory({ ...LEVEL, sourceCsv: source(rows) })._unsafeUnwrapErr()).toMatchObject({
      reason: 'empty_dataset',
      detail: 'doublon 84 Déchets',
    })
  })

  it('refuse une valeur qui n’est pas un nombre', () => {
    const rows = REGION_84_2021.map((row) => row.replace('1000.5', 'abc'))
    expect(buildCitepaInventory({ ...LEVEL, sourceCsv: source(rows) })._unsafeUnwrapErr()).toMatchObject({
      reason: 'unreadable',
    })
  })

  it('refuse une source sans 2021', () => {
    const rows = REGION_84_2021.map((row) => row.replace('2021', '2018'))
    expect(buildCitepaInventory({ ...LEVEL, sourceCsv: source(rows) })._unsafeUnwrapErr()).toMatchObject({
      reason: 'empty_dataset',
      detail: 'aucune ligne de 2021',
    })
  })

  it('refuse une source dont il manque la colonne du code', () => {
    const csv = source(REGION_84_2021).replace('geocode_region', 'code')
    expect(buildCitepaInventory({ ...LEVEL, sourceCsv: csv })._unsafeUnwrapErr()).toMatchObject({
      reason: 'columns_mismatch',
    })
  })

  it('refuse un CSV illisible', () => {
    expect(buildCitepaInventory({ ...LEVEL, sourceCsv: `${HEADER}\n"2021` })._unsafeUnwrapErr()).toMatchObject({
      reason: 'malformed_csv',
    })
  })
})
