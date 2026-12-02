import { describe, expect, it } from 'vitest'
import { buildTransportEmissions } from './build-transport-emissions.ts'

const VALID_ROWS = [
  'emi_mob_vp_domtra,2023,30,MtCO2e',
  'emi_mob_vp_autre,2023,36,MtCO2e',
  'emi_mob_vp_bus,2023,3,MtCO2e',
  'emi_mob_vp_2roues,2023,1.5,MtCO2e',
  'emi_fret_vul,2023,17,MtCO2e',
  'emi_fret_pl,2023,28,MtCO2e',
  'emi_tra_autres,2023,6.5,MtCO2e',
]

function source(rows: readonly string[] = VALID_ROWS): string {
  return ['code_traj_supra,annee,valeur,unite', ...rows].join('\n') + '\n'
}

describe('buildTransportEmissions', () => {
  it('écrit une ligne par sous-secteur, sous son code de catégorie', () => {
    const lines = buildTransportEmissions(source())._unsafeUnwrap().csv.trim().split('\n')
    expect([lines[0], lines[1], lines[7], lines.length]).toEqual([
      'category,year,value',
      'voitures_domicile_travail,2023,30',
      'non_routier,2023,6.5',
      8,
    ])
  })

  it('totalise les émissions : 122 MtCO2e', () => {
    expect(buildTransportEmissions(source())._unsafeUnwrap().totals).toEqual({ value: '122' })
  })

  it('refuse un sous-secteur absent', () => {
    const rows = VALID_ROWS.filter((row) => !row.startsWith('emi_fret_vul'))
    expect(buildTransportEmissions(source(rows))._unsafeUnwrapErr()).toMatchObject({
      reason: 'empty_dataset',
      detail: 'manque vul',
    })
  })

  it('refuse un sous-secteur en double', () => {
    expect(buildTransportEmissions(source([...VALID_ROWS, 'emi_fret_vul,2023,1,MtCO2e']))._unsafeUnwrapErr()).toMatchObject({
      reason: 'empty_dataset',
      detail: 'doublon vul',
    })
  })

  it('refuse un code inconnu', () => {
    expect(buildTransportEmissions(source([...VALID_ROWS, 'emi_avion,2023,1,MtCO2e']))._unsafeUnwrapErr()).toMatchObject({
      reason: 'unreadable',
      detail: 'code emi_avion inconnu',
    })
  })
})
