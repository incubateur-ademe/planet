import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildOrecInventory } from './build-orec-inventory.ts'
import { OREC_INVENTORY_SECTORS } from './orec-inventory-sectors.ts'
import { readOrecInventorySource } from './read-orec-inventory-source.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

OREC_INVENTORY_SECTORS.forEach((sector) => {
  const build = readOrecInventorySource({ dataDirectory, sector }).andThen((sourceCsv) =>
    buildOrecInventory({ sourceCsv, indicators: sector.indicators }),
  )
  if (build.isErr()) {
    console.error(JSON.stringify(build.error))
    process.exitCode = 1
    return
  }
  const { csv, rowCount, totals } = build.value
  writeFileSync(join(dataDirectory, 'orec-bouquet', sector.file), csv)
  console.log(JSON.stringify({ file: sector.file, rows: rowCount, checksum: createHash('sha256').update(csv).digest('hex'), totals }))
})
