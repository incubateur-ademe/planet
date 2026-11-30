import { join } from 'node:path'
import type { Result } from 'neverthrow'
import type { InvalidDataset } from '../../domain/data-source.ts'
import { findDatasetEntry } from '../../infrastructure/csv/manifest.ts'
import { readManifestSourceText } from '../../infrastructure/csv/read-manifest-source.ts'
import { toInvalidDataset } from '../../infrastructure/csv/violation.ts'

const trajectoriesDataset = 'snbc3-poids-lourds/trajectories'
const heavyVehicleFolder = 'snbc3-poids-lourds'
const sourceFile = 'sources/snbc3-hypotheses-run3-poids-lourds.csv'

function readHeavyVehicleSource(dataDirectory: string): Result<string, InvalidDataset> {
  return findDatasetEntry({
    rootDirectory: dataDirectory,
    folder: heavyVehicleFolder,
    file: 'trajectories.csv',
  })
    .mapErr(toInvalidDataset(trajectoriesDataset))
    .andThen((entry) =>
      readManifestSourceText({
        folderPath: join(dataDirectory, heavyVehicleFolder),
        entry,
        file: sourceFile,
        dataset: trajectoriesDataset,
      }),
    )
}

export { readHeavyVehicleSource }
