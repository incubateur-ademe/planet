import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildTransportEmissions } from './build-transport-emissions.ts'
import { readTransportEmissionsSource } from './read-transport-emissions-source.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

const build = readTransportEmissionsSource(dataDirectory).andThen(buildTransportEmissions)

if (build.isErr()) {
  console.error(JSON.stringify(build.error))
  process.exitCode = 1
} else {
  const { csv, rowCount, totals } = build.value
  writeFileSync(join(dataDirectory, 'snbc3-emissions-transport', 'emissions.csv'), csv)
  console.log(JSON.stringify({ rows: rowCount, totals }))
}
