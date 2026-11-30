import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildHeavyVehicleTrajectories } from './build-heavy-vehicle-trajectories.ts'
import { readHeavyVehicleSource } from './read-heavy-vehicle-sources.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

const build = readHeavyVehicleSource(dataDirectory).andThen(buildHeavyVehicleTrajectories)

if (build.isErr()) {
  console.error(JSON.stringify(build.error))
  process.exitCode = 1
} else {
  const { csv, rowCount, totals } = build.value
  writeFileSync(join(dataDirectory, 'snbc3-poids-lourds', 'trajectories.csv'), csv)
  console.log(JSON.stringify({ rows: rowCount, totals }))
}
