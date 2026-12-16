import { join } from 'node:path'
import { CONSTANTS_WITHOUT_DATA } from './constants-without-data.ts'
import type { SourcesInputs } from './build-sources-documents.ts'
import { PRODUCERS } from './producers.ts'
import { readDatasetSummaries } from './read-dataset-entries.ts'
import { parseSourcedConstants, readSourceFiles } from './read-sourced-constants.ts'
import { SOURCE_USAGES } from './source-usages.ts'

const repositoryRoot = join(import.meta.dirname, '..', '..', '..')

const sourceDirectory = join(repositoryRoot, 'src')

const dataDirectory = join(repositoryRoot, 'data')

const markdownTarget = join(repositoryRoot, 'docs', 'sources-par-scenario.md')

const csvTarget = join(repositoryRoot, 'docs', 'sources-par-scenario.csv')

function readSourcesInputs(): SourcesInputs {
  return {
    usages: SOURCE_USAGES,
    producers: PRODUCERS,
    datasets: readDatasetSummaries(dataDirectory),
    constants: readSourceFiles(sourceDirectory).flatMap(parseSourcedConstants),
    constantsWithoutData: CONSTANTS_WITHOUT_DATA,
  }
}

export { csvTarget, markdownTarget, readSourcesInputs }
