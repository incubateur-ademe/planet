import { join } from 'node:path'
import type { Result } from 'neverthrow'
import type { InvalidDataset } from '../../domain/data-source.ts'
import { findDatasetEntry } from '../../infrastructure/csv/manifest.ts'
import { readManifestSourceText } from '../../infrastructure/csv/read-manifest-source.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'

const emissionsDataset = 'snbc3-emissions-transport/emissions'
const emissionsFolder = 'snbc3-emissions-transport'
const sourceFile = 'sources/snbc3-emissions-transport-hexagone.csv'

function readTransportEmissionsSource(dataDirectory: string): Result<string, InvalidDataset> {
  return findDatasetEntry({
    rootDirectory: dataDirectory,
    folder: emissionsFolder,
    file: 'emissions.csv',
  })
    .mapErr(toInvalidDataset(emissionsDataset))
    .andThen((entry) =>
      readManifestSourceText({
        folderPath: join(dataDirectory, emissionsFolder),
        entry,
        file: sourceFile,
        dataset: emissionsDataset,
      }),
    )
}

export { readTransportEmissionsSource }
