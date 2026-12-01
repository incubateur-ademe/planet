import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildNationalTrajectories } from './build-national-trajectories.ts'
import { readNationalSource } from './read-national-sources.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

const build = readNationalSource(dataDirectory).andThen(buildNationalTrajectories)

if (build.isErr()) {
  console.error(JSON.stringify(build.error))
  process.exitCode = 1
} else {
  const { csv, rowCount, totals } = build.value
  writeFileSync(join(dataDirectory, 'snbc3-hypotheses-nationales', 'trajectories.csv'), csv)
  console.log(JSON.stringify({ rows: rowCount, totals }))
}
