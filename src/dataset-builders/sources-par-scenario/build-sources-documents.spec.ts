import { describe, expect, it } from 'vitest'
import { buildSourcesCsv } from './build-sources-documents.ts'
import { PRODUCERS } from './producers.ts'
import type { Usage } from './source-usages.ts'

const usage: Usage = {
  scenario: 'dechets',
  steps: ['dechets_sobriete'],
  data: 'Tonnes « traitées » ; par site',
  role: 'donnée du territoire',
  source: 'georisques',
  reference: 'IREP 2022, chapitre "20"',
  inPackage: {},
  plannedBy: 'tableur',
  gap: 'aucun',
}

describe('buildSourcesCsv', () => {
  it('protège chaque champ par des guillemets, double les guillemets et commence par la marque UTF-8', () => {
    const csv = buildSourcesCsv({
      usages: [usage],
      producers: PRODUCERS,
      datasets: [],
      constants: [],
      constantsWithoutData: [],
    })
    const [header = '', row = ''] = csv.split('\n')
    expect({ bom: header.startsWith('﻿"Scénario"'), row }).toEqual({
      bom: true,
      row: '"Déchets (`scenario_dechets`)";"levier sobriété";"Tonnes « traitées » ; par site";"donnée du territoire";"Géorisques (IREP)";"IREP 2022, chapitre ""20""";"";"";"";"";"";"tableur";"aucun";"";"Ouverte";"Licence Ouverte Etalab 2.0";""',
    })
  })
})
