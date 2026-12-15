import { join } from 'node:path'
import type { Result } from 'neverthrow'
import type { InvalidDataset } from '../../domain/data-source.ts'
import { findDatasetEntry } from '../../infrastructure/csv/manifest.ts'
import { readManifestSourceText } from '../../infrastructure/csv/read-manifest-source.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'
import type { CitepaInventoryLevel } from './citepa-inventory-levels.ts'

const inventoryFolder = 'citepa-inventaire'

function readCitepaInventorySource({
  dataDirectory,
  level,
}: {
  dataDirectory: string
  level: CitepaInventoryLevel
}): Result<string, InvalidDataset> {
  const dataset = `${inventoryFolder}/${level.file.replace('.csv', '')}`
  return findDatasetEntry({ rootDirectory: dataDirectory, folder: inventoryFolder, file: level.file })
    .mapErr(toInvalidDataset(dataset))
    .andThen((entry) =>
      readManifestSourceText({ folderPath: join(dataDirectory, inventoryFolder), entry, file: level.source, dataset }),
    )
}

export { readCitepaInventorySource }
