import { describe, expect, it } from 'vitest'
import { toBig } from './big-number.ts'
import { interpolateAtYear } from './trajectory.ts'

const POINTS = [
  { year: toBig('2023'), value: toBig('30') },
  { year: toBig('2030'), value: toBig('20') },
  { year: toBig('2035'), value: toBig('10') },
]

describe('interpolateAtYear', () => {
  it('renvoie la valeur d’une année présente : 20 en 2030', () => {
    expect(interpolateAtYear({ points: POINTS, year: toBig('2030') })._unsafeUnwrap().toFixed()).toBe('20')
  })

  it('interpole linéairement entre deux années : 2 ans sur 5 entre 20 et 10 donnent 16', () => {
    expect(interpolateAtYear({ points: POINTS, year: toBig('2032') })._unsafeUnwrap().toFixed()).toBe('16')
  })

  it('accepte des points donnés dans le désordre', () => {
    expect(interpolateAtYear({ points: [...POINTS].reverse(), year: toBig('2032') })._unsafeUnwrap().toFixed()).toBe('16')
  })

  it('refuse une année avant la première : 2020', () => {
    expect(interpolateAtYear({ points: POINTS, year: toBig('2020') })._unsafeUnwrapErr()).toEqual({ kind: 'year_out_of_trajectory', year: '2020' })
  })

  it('refuse toute année quand il n’y a aucun point', () => {
    expect(interpolateAtYear({ points: [], year: toBig('2030') })._unsafeUnwrapErr()).toEqual({ kind: 'year_out_of_trajectory', year: '2030' })
  })

  it('refuse une année après la dernière : 2040', () => {
    expect(interpolateAtYear({ points: POINTS, year: toBig('2040') })._unsafeUnwrapErr()).toMatchObject({
      kind: 'year_out_of_trajectory',
    })
  })
})
