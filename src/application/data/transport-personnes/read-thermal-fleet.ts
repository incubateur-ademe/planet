import type { PassengerThermalFleet } from '../../../domain/passenger-transport.ts'
import { Result } from 'neverthrow'
import { requireQuantityColumn } from '../../require-column.ts'
import type { DataSource, DataSourceError } from '../../../domain/data-source.ts'
import type { Level, Territory } from '../../../domain/territory.ts'
import { readTransportRow } from './read-transport-row.ts'

function readThermalFleet({
  dataSource,
  territory,
}: {
  dataSource: DataSource
  territory: Territory<Level>
}): Result<PassengerThermalFleet, DataSourceError> {
  return readTransportRow({ dataSource, territory }).andThen(({ dataset, row }) =>
    Result.combine([
      requireQuantityColumn<'KgCo2ePerVehicleKilometre'>({
        dataset,
        row,
        column: 'car_thermal_emission_factor_kg_per_km',
      }),
      requireQuantityColumn<'KgCo2ePerVehicleKilometre'>({
        dataset,
        row,
        column: 'bus_thermal_emission_factor_kg_per_km',
      }),
      requireQuantityColumn<'Fraction'>({ dataset, row, column: 'car_thermal_fleet_share' }),
      requireQuantityColumn<'Fraction'>({ dataset, row, column: 'bus_thermal_fleet_share' }),
    ]).map(
      ([
        carThermalEmissionFactor,
        busThermalEmissionFactor,
        carThermalFleetShare,
        busThermalFleetShare,
      ]) => ({
        carThermalEmissionFactor,
        busThermalEmissionFactor,
        carThermalFleetShare,
        busThermalFleetShare,
      }),
    ),
  )
}

export { readThermalFleet }
