import { writeFileSync } from 'node:fs'
import { buildSourcesCsv, buildSourcesMarkdown } from './build-sources-documents.ts'
import { csvTarget, markdownTarget, readSourcesInputs } from './read-sources-inputs.ts'

const inputs = readSourcesInputs()

writeFileSync(markdownTarget, buildSourcesMarkdown(inputs))
writeFileSync(csvTarget, buildSourcesCsv(inputs))
