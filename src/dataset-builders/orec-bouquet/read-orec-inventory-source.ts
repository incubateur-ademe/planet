import { join } from 'node:path'
import type { Result } from 'neverthrow'
import type { InvalidDataset } from '../../domain/data-source.ts'
import { findDatasetEntry } from '../../infrastructure/csv/manifest.ts'
import { readManifestSourceText } from '../../infrastructure/csv/read-manifest-source.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'
import type { OrecInventorySector } from './orec-inventory-sectors.ts'

const inventoryFolder = 'orec-bouquet'
const sourceFile = 'sources/orec-emissions-ges-secteur-epci-2021-2024.csv'

function readOrecInventorySource({
  dataDirectory,
  sector,
}: {
  dataDirectory: string
  sector: OrecInventorySector
}): Result<string, InvalidDataset> {
  const dataset = `${inventoryFolder}/${sector.file.replace('.csv', '')}`
  return findDatasetEntry({ rootDirectory: dataDirectory, folder: inventoryFolder, file: sector.file })
    .mapErr(toInvalidDataset(dataset))
    .andThen((entry) =>
      readManifestSourceText({ folderPath: join(dataDirectory, inventoryFolder), entry, file: sourceFile, dataset }),
    )
}

export { readOrecInventorySource }
