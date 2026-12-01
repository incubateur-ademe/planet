import { join } from 'node:path'
import type { Result } from 'neverthrow'
import type { InvalidDataset } from '../../domain/data-source.ts'
import { findDatasetEntry } from '../../infrastructure/csv/manifest.ts'
import { readManifestSourceText } from '../../infrastructure/csv/read-manifest-source.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'

const trajectoriesDataset = 'snbc3-foret/trajectories'
const forestFolder = 'snbc3-foret'
const sourceFile = 'sources/snbc3-hypotheses-run3-foret.csv'

function readForestSource(dataDirectory: string): Result<string, InvalidDataset> {
  return findDatasetEntry({
    rootDirectory: dataDirectory,
    folder: forestFolder,
    file: 'trajectories.csv',
  })
    .mapErr(toInvalidDataset(trajectoriesDataset))
    .andThen((entry) =>
      readManifestSourceText({
        folderPath: join(dataDirectory, forestFolder),
        entry,
        file: sourceFile,
        dataset: trajectoriesDataset,
      }),
    )
}

export { readForestSource }
