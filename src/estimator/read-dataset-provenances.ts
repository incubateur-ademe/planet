import { Result } from 'neverthrow'
import type { DatasetReadRecorder } from '../application/estimate/record-dataset-reads.ts'
import type { DataSource, DataSourceError, DatasetProvenance } from '../domain/data-source.ts'

// Source : choix de conception, non validé : le référentiel des communes sert à tous les leviers et n'entre pas dans la provenance des données d'un résultat
const TERRITORY_DATASET_PREFIX = 'territoires/'

function readDatasetProvenances({
  recorder,
  dataSource,
}: {
  recorder: DatasetReadRecorder
  dataSource: DataSource
}): Result<readonly DatasetProvenance[], DataSourceError> {
  return Result.combine(
    recorder
      .takeReadDatasets()
      .filter((dataset) => !dataset.startsWith(TERRITORY_DATASET_PREFIX))
      .map((dataset) => dataSource.provenance(dataset)),
  )
}

export { readDatasetProvenances }
