import { describe, expect, it } from 'vitest'
import { toBig } from '../../../domain/big-number.ts'
import type { DataRow } from '../../../domain/data-source.ts'
import { createTemporaryCsvDataSource } from '../../../testing/temporary-csv-data-source.ts'
import { readNationalAssumption } from './read-national-assumption.ts'

function row(series: string, year: string, value: string): DataRow {
  return { trajectory_id: `${series}:${year}`, series, year, value }
}

const dataSource = createTemporaryCsvDataSource({
  'snbc3-hypotheses-nationales/trajectories': {
    keyColumn: 'trajectory_id',
    rows: [
      row('biomethane_share', '2023', '0.03'),
      row('biomethane_share', '2030', '0.11'),
      row('biomethane_share', '2035', '0.2'),
      row('genetic_selection_reduction', '2020', '0'),
      row('genetic_selection_reduction', '2030', '0'),
      row('genetic_selection_reduction', '2050', '-0.05'),
    ],
  },
})

function readAt({ series, year }: { series: 'biomethane_share' | 'genetic_selection_reduction'; year: string }) {
  return readNationalAssumption({ dataSource, series, year: toBig(year) })
}

describe('readNationalAssumption', () => {
  it('lit la valeur d’une année donnée : le biométhane de 2030 vaut 0,11', () => {
    expect(readAt({ series: 'biomethane_share', year: '2030' })._unsafeUnwrap().toFixed()).toBe('0.11')
  })

  it('interpole linéairement entre deux années : 2032 entre 0,11 et 0,2 donne 0,146', () => {
    expect(readAt({ series: 'biomethane_share', year: '2032' })._unsafeUnwrap().toFixed()).toBe('0.146')
  })

  it('interpole sur les années vides de la feuille : la sélection génétique de 2040, entre 2030 et 2050, vaut −0,025', () => {
    expect(readAt({ series: 'genetic_selection_reduction', year: '2040' })._unsafeUnwrap().toFixed()).toBe('-0.025')
  })

  it('refuse une année hors de la trajectoire, avec la série et l’année', () => {
    expect(readAt({ series: 'biomethane_share', year: '2050' })._unsafeUnwrapErr()).toMatchObject({
      kind: 'invalid_dataset',
      reason: 'empty_dataset',
      detail: 'biomethane_share : l’année 2050 est hors de la trajectoire',
    })
  })

  it('refuse une série absente du jeu', () => {
    expect(readAt({ series: 'genetic_selection_reduction', year: '2010' })._unsafeUnwrapErr()).toMatchObject({
      kind: 'invalid_dataset',
    })
  })
})
