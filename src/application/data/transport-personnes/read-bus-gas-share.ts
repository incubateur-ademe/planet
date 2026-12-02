import type { Result } from 'neverthrow'
import type { DataSource, DataSourceError } from '../../../domain/data-source.ts'
import type { Level, Territory } from '../../../domain/territory.ts'
import type { Fraction } from '../../../domain/units.ts'
import { requireQuantityColumn } from '../../require-column.ts'
import { readTransportRow } from './read-transport-row.ts'

function readBusGasShare({
  dataSource,
  territory,
}: {
  dataSource: DataSource
  territory: Territory<Level>
}): Result<Fraction, DataSourceError> {
  return readTransportRow({ dataSource, territory }).andThen(({ dataset, row }) =>
    requireQuantityColumn<'Fraction'>({ dataset, row, column: 'bus_thermal_gas_emission_share' }),
  )
}

export { readBusGasShare }
