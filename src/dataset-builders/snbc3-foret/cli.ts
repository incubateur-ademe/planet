import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildForestTrajectories } from './build-forest-trajectories.ts'
import { readForestSource } from './read-forest-sources.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

const build = readForestSource(dataDirectory).andThen(buildForestTrajectories)

if (build.isErr()) {
  console.error(JSON.stringify(build.error))
  process.exitCode = 1
} else {
  const { csv, rowCount, totals } = build.value
  writeFileSync(join(dataDirectory, 'snbc3-foret', 'trajectories.csv'), csv)
  console.log(JSON.stringify({ rows: rowCount, totals }))
}
