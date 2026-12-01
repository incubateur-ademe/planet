import { join } from 'node:path'
import type { Result } from 'neverthrow'
import type { InvalidDataset } from '../../domain/data-source.ts'
import { findDatasetEntry } from '../../infrastructure/csv/manifest.ts'
import { readManifestSourceText } from '../../infrastructure/csv/read-manifest-source.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'

const trajectoriesDataset = 'snbc3-hypotheses-nationales/trajectories'
const nationalFolder = 'snbc3-hypotheses-nationales'
const sourceFile = 'sources/snbc3-hypotheses-run3-nationales.csv'

function readNationalSource(dataDirectory: string): Result<string, InvalidDataset> {
  return findDatasetEntry({
    rootDirectory: dataDirectory,
    folder: nationalFolder,
    file: 'trajectories.csv',
  })
    .mapErr(toInvalidDataset(trajectoriesDataset))
    .andThen((entry) =>
      readManifestSourceText({
        folderPath: join(dataDirectory, nationalFolder),
        entry,
        file: sourceFile,
        dataset: trajectoriesDataset,
      }),
    )
}

export { readNationalSource }
