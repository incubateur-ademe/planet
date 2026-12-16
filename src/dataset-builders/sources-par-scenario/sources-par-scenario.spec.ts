import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildSourcesCsv, buildSourcesMarkdown } from './build-sources-documents.ts'
import { csvTarget, markdownTarget, readSourcesInputs } from './read-sources-inputs.ts'

const inputs = readSourcesInputs()

const usedDatasets = new Set(inputs.usages.flatMap((usage) => usage.inPackage.datasets ?? []))

const usedConstants = new Set(inputs.usages.flatMap((usage) => usage.inPackage.constants ?? []))

const constantsWithoutData = new Set(inputs.constantsWithoutData.flatMap(({ constants }) => constants))

const sourcedConstantKeys = new Set(inputs.constants.map(({ key }) => key))

const RUNTIME_EXCLUDED_FOLDERS = ['dataset-builders/', 'testing/']

const SOURCES_WITHOUT_DOCUMENT = /^(choix de conception|élément neutre)/u

const constantsCitingADocument = inputs.constants.filter(
  ({ file, source }) =>
    !RUNTIME_EXCLUDED_FOLDERS.some((folder) => file.startsWith(folder)) && !SOURCES_WITHOUT_DOCUMENT.test(source),
)

describe('sources par scénario', () => {
  it('les fichiers générés reprennent le registre (pnpm build:sources)', () => {
    expect({
      markdown: readFileSync(markdownTarget, 'utf8'),
      csv: readFileSync(csvTarget, 'utf8'),
    }).toEqual({ markdown: buildSourcesMarkdown(inputs), csv: buildSourcesCsv(inputs) })
  })

  it('chaque fichier de data/ est lu par au moins un usage', () => {
    expect(inputs.datasets.map(({ id }) => id).filter((id) => !usedDatasets.has(id))).toEqual([])
  })

  it('chaque jeu cité par un usage existe dans un manifeste', () => {
    const knownDatasets = new Set(inputs.datasets.map(({ id }) => id))
    expect([...usedDatasets].filter((id) => !knownDatasets.has(id))).toEqual([])
  })

  it('chaque constante citée existe et porte un commentaire « // Source : »', () => {
    expect([...usedConstants, ...constantsWithoutData].filter((key) => !sourcedConstantKeys.has(key))).toEqual([])
  })

  it('chaque constante du calcul qui cite un document est un usage ou une constante sans donnée', () => {
    expect(
      constantsCitingADocument
        .map(({ key }) => key)
        .filter((key) => !usedConstants.has(key) && !constantsWithoutData.has(key)),
    ).toEqual([])
  })

  it('aucune constante n’est à la fois un usage et une constante sans donnée', () => {
    expect([...usedConstants].filter((key) => constantsWithoutData.has(key))).toEqual([])
  })

  it('chaque producteur est la source d’au moins un usage', () => {
    const usedProducers = new Set<string>(inputs.usages.map(({ source }) => source))
    expect(Object.keys(inputs.producers).filter((producer) => !usedProducers.has(producer))).toEqual([])
  })
})
