import { err, ok } from 'neverthrow'
import { describe, expect, it } from 'vitest'
import { recordDatasetReads } from '../application/estimate/record-dataset-reads.ts'
import { missingData, type DataSource } from '../domain/data-source.ts'
import { readDatasetProvenances } from './read-dataset-provenances.ts'

const dataSource: DataSource = {
  provenance: (dataset) =>
    dataset === 'absent/jeu'
      ? err(missingData({ dataset, key: '84' }))
      : ok({ dataset, source: `source de ${dataset}`, vintage: '2022', retrievedOn: '2026-01-01' }),
  constant: () => err(missingData({ dataset: 'constante', key: 'x' })),
  row: () => err(missingData({ dataset: 'ligne', key: '84' })),
  rows: () => ok([]),
}

describe('readDatasetProvenances', () => {
  it('renvoie la provenance des jeux lus, sans le référentiel des communes', () => {
    const recorder = recordDatasetReads(dataSource)
    recorder.dataSource.rows('dechets/treatment-flows')
    recorder.dataSource.rows('territoires/communes')
    recorder.dataSource.rows('dechets/emission-factors')
    const provenances = readDatasetProvenances({ recorder, dataSource })._unsafeUnwrap()
    expect(provenances.map(({ dataset }) => dataset)).toEqual([
      'dechets/treatment-flows',
      'dechets/emission-factors',
    ])
  })

  it('ne renvoie rien quand aucun jeu n’a été lu', () => {
    const recorder = recordDatasetReads(dataSource)
    expect(readDatasetProvenances({ recorder, dataSource })._unsafeUnwrap()).toEqual([])
  })

  it('propage l’erreur d’un jeu dont la provenance est absente', () => {
    const recorder = recordDatasetReads(dataSource)
    recorder.dataSource.rows('absent/jeu')
    expect(readDatasetProvenances({ recorder, dataSource })._unsafeUnwrapErr()).toMatchObject({
      kind: 'missing_data',
    })
  })
})
