import { describe, expect, it } from 'vitest'
import { toBig } from '../../../domain/big-number.ts'
import type { DataRow } from '../../../domain/data-source.ts'
import { createTemporaryCsvDataSource } from '../../../testing/temporary-csv-data-source.ts'
import { readBiofuelEmissionFactorRatio } from './read-biofuel-emission-factor-ratio.ts'

function row(year: string, value: string): DataRow {
  return {
    trajectory_id: `biofuel_incorporation_diesel:${year}`,
    series: 'biofuel_incorporation_diesel',
    year,
    value,
  }
}

const dataSource = createTemporaryCsvDataSource({
  'snbc3-poids-lourds/trajectories': {
    keyColumn: 'trajectory_id',
    rows: [row('2023', '0.086'), row('2030', '0.13'), row('2035', '0.19')],
  },
})

function ratioAt(year: string) {
  return readBiofuelEmissionFactorRatio({ dataSource, year: toBig(year) })._unsafeUnwrap()
}

describe('readBiofuelEmissionFactorRatio', () => {
  it('donne 1 − (0,13 − 0,086) = 0,956 en 2030', () => {
    const { ratio, referenceIncorporation, horizonIncorporation } = ratioAt('2030')
    expect([ratio, referenceIncorporation, horizonIncorporation].map((value) => value.toFixed())).toEqual([
      '0.956',
      '0.086',
      '0.13',
    ])
  })

  it('interpole : 2 ans sur 5 entre 0,13 et 0,19 donnent 0,154, soit 1 − 0,068 = 0,932', () => {
    expect(ratioAt('2032').ratio.toFixed()).toBe('0.932')
  })

  it('donne 1 en 2023, année de référence', () => {
    expect(ratioAt('2023').ratio.toFixed()).toBe('1')
  })

  it('refuse une année hors de la trajectoire : 2040', () => {
    expect(
      readBiofuelEmissionFactorRatio({ dataSource, year: toBig('2040') })._unsafeUnwrapErr(),
    ).toMatchObject({ kind: 'invalid_dataset' })
  })
})
