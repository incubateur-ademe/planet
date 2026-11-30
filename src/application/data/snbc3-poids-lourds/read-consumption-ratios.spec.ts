import { describe, expect, it } from 'vitest'
import { toBig } from '../../../domain/big-number.ts'
import type { DataRow } from '../../../domain/data-source.ts'
import { createTemporaryCsvDataSource } from '../../../testing/temporary-csv-data-source.ts'
import { readConsumptionRatios } from './read-consumption-ratios.ts'

function row(series: string, year: string, value: string): DataRow {
  return { trajectory_id: `${series}:${year}`, series, year, value }
}

const ROWS: readonly DataRow[] = [
  row('consumption_diesel', '2023', '30'),
  row('consumption_diesel', '2030', '27'),
  row('consumption_diesel', '2035', '24'),
  row('consumption_electric', '2023', '100'),
  row('consumption_electric', '2030', '90'),
  row('consumption_electric', '2035', '70'),
  row('fleet_share_diesel', '2023', '1'),
]

const dataSource = createTemporaryCsvDataSource({
  'snbc3-poids-lourds/trajectories': { keyColumn: 'trajectory_id', rows: ROWS },
})

function ratios(year: number) {
  return readConsumptionRatios({ dataSource, year: toBig(year.toFixed()) })._unsafeUnwrap()
}

describe('readConsumptionRatios', () => {
  it('donne 0,9 pour le diesel et 0,9 pour l’électrique en 2030 : 27 ÷ 30 et 90 ÷ 100', () => {
    const { thermal, electric } = ratios(2030)
    expect([thermal.toFixed(), electric.toFixed()]).toEqual(['0.9', '0.9'])
  })

  it('interpole entre deux années : en 2032, 25,8 ÷ 30 = 0,86 et 82 ÷ 100 = 0,82', () => {
    const { thermal, electric } = ratios(2032)
    expect([thermal.toFixed(), electric.toFixed()]).toEqual(['0.86', '0.82'])
  })

  it('donne 1 pour l’année de référence 2023', () => {
    const { thermal, electric } = ratios(2023)
    expect([thermal.toFixed(), electric.toFixed()]).toEqual(['1', '1'])
  })

  it('renvoie aussi les consommations de départ et d’arrivée, pour les hypothèses appliquées', () => {
    const result = ratios(2030)
    expect([result.dieselReference, result.dieselHorizon, result.electricReference, result.electricHorizon].map((value) => value.toFixed())).toEqual(['30', '27', '100', '90'])
  })

  it('refuse une année hors de la trajectoire : 2040', () => {
    expect(readConsumptionRatios({ dataSource, year: toBig('2040') })._unsafeUnwrapErr()).toMatchObject({
      kind: 'invalid_dataset',
    })
  })

  it('refuse un jeu sans la série de consommation', () => {
    const incomplete = createTemporaryCsvDataSource({
      'snbc3-poids-lourds/trajectories': { keyColumn: 'trajectory_id', rows: [row('fleet_share_diesel', '2023', '1')] },
    })
    expect(readConsumptionRatios({ dataSource: incomplete, year: toBig('2030') })._unsafeUnwrapErr()).toMatchObject({
      kind: 'invalid_dataset',
    })
  })
})
