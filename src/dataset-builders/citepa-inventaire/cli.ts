import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildCitepaInventory } from './build-citepa-inventory.ts'
import { CITEPA_INVENTORY_LEVELS } from './citepa-inventory-levels.ts'
import { readCitepaInventorySource } from './read-citepa-inventory-source.ts'

const dataDirectory = join(import.meta.dirname, '..', '..', '..', 'data')

CITEPA_INVENTORY_LEVELS.forEach((level) => {
  const build = readCitepaInventorySource({ dataDirectory, level }).andThen((sourceCsv) =>
    buildCitepaInventory({ sourceCsv, sourceCodeColumn: level.sourceCodeColumn, codeColumn: level.codeColumn }),
  )
  if (build.isErr()) {
    console.error(JSON.stringify(build.error))
    process.exitCode = 1
    return
  }
  const { csv, rowCount, totals } = build.value
  writeFileSync(join(dataDirectory, 'citepa-inventaire', level.file), csv)
  console.log(JSON.stringify({ file: level.file, rows: rowCount, checksum: createHash('sha256').update(csv).digest('hex'), totals }))
})
