import { describe, expect, it } from 'vitest'
import { toBig } from '../../../domain/big-number.ts'
import type { DataRow } from '../../../domain/data-source.ts'
import { createTemporaryCsvDataSource } from '../../../testing/temporary-csv-data-source.ts'
import { readForestTrajectories } from './read-forest-trajectories.ts'

function row(series: string, year: string, value: string): DataRow {
  return { trajectory_id: `${series}:${year}`, series, year, value }
}

const ROWS: readonly DataRow[] = [
  row('forest_sink_mtco2e', '2024', '-64'),
  row('forest_sink_mtco2e', '2030', '-34'),
  row('forest_sink_mtco2e', '2050', '-14'),
  row('harvest_mtco2', '2021', '80'),
  row('harvest_mtco2', '2030', '86'),
  row('harvest_mtco2', '2050', '88'),
  row('forest_area_kha', '2020', '18000'),
]

const dataSource = createTemporaryCsvDataSource({
  'snbc3-foret/trajectories': { keyColumn: 'trajectory_id', rows: ROWS },
})

function readAt({ referenceYear, horizonYear }: { referenceYear: string; horizonYear: string }) {
  return readForestTrajectories({
    dataSource,
    referenceYear: toBig(referenceYear),
    horizonYear: toBig(horizonYear),
  })._unsafeUnwrap()
}

describe('readForestTrajectories', () => {
  it('lit le puits et les prélèvements des années de référence et d’horizon : 2024 et 2030', () => {
    const trajectories = readAt({ referenceYear: '2024', horizonYear: '2030' })
    expect([
      trajectories.sinkReference.toFixed(),
      trajectories.sinkHorizon.toFixed(),
      trajectories.harvestHorizon.toFixed(),
    ]).toEqual(['-64', '-34', '86'])
  })

  it('interpole entre deux années données : les prélèvements de 2024 sont à 3 ÷ 9 de 80 à 86, soit 82', () => {
    expect(readAt({ referenceYear: '2024', horizonYear: '2030' }).harvestReference.toFixed()).toBe('82')
  })

  it('interpole le puits de 2040 entre −34 en 2030 et −14 en 2050 : −24', () => {
    expect(readAt({ referenceYear: '2024', horizonYear: '2040' }).sinkHorizon.toFixed()).toBe('-24')
  })

  it('refuse une année hors de la trajectoire : 2060', () => {
    expect(
      readForestTrajectories({ dataSource, referenceYear: toBig('2024'), horizonYear: toBig('2060') })._unsafeUnwrapErr(),
    ).toMatchObject({ kind: 'invalid_dataset' })
  })

  it('refuse un jeu sans la série du puits', () => {
    const incomplete = createTemporaryCsvDataSource({
      'snbc3-foret/trajectories': { keyColumn: 'trajectory_id', rows: [row('harvest_mtco2', '2021', '80')] },
    })
    expect(
      readForestTrajectories({ dataSource: incomplete, referenceYear: toBig('2024'), horizonYear: toBig('2030') })._unsafeUnwrapErr(),
    ).toMatchObject({ kind: 'invalid_dataset' })
  })
})
