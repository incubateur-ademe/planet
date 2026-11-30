import { PACKAGE_DATA_DIRECTORY } from './create-default-estimator.ts'
import { createCombiner, type Combiner } from './estimator/combine.ts'
import { createCsvDataSource } from './infrastructure/csv/csv-data-source.ts'

function createDefaultCombiner(): Combiner {
  return createCombiner(createCsvDataSource(PACKAGE_DATA_DIRECTORY))
}

export { createDefaultCombiner }
