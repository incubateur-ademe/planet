import type BigNumber from 'bignumber.js'
import { ok, type Result } from 'neverthrow'
import { readTransportEmissions } from '../application/data/snbc3-emissions-transport/read-transport-emissions.ts'
import { sum } from '../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../domain/data-source.ts'
import type { PassengerOutOfScope } from './combine-passenger-levers.ts'
import type { ScenarioPersonnesRequest } from './scenario-personnes-request.ts'

type PersonnesProjection = NonNullable<ScenarioPersonnesRequest['parameters']['projection']>

function splitWithNationalKey({
  dataSource,
  total,
}: {
  dataSource: DataSource
  total: BigNumber
}): Result<PassengerOutOfScope, DataSourceError> {
  return readTransportEmissions({
    dataSource,
    categories: ['voitures_autres_motifs', 'deux_roues', 'bus_cars'],
  }).map((national) => {
    const nationalTotal = sum([national.voitures_autres_motifs, national.deux_roues, national.bus_cars])
    const shareOf = (emissions: BigNumber): BigNumber => {
      const share = emissions.dividedBy(nationalTotal)
      return total.times(share)
    }
    return {
      cars: shareOf(national.voitures_autres_motifs),
      twoWheelers: shareOf(national.deux_roues),
      buses: shareOf(national.bus_cars),
    }
  })
}

function resolvePassengerOutOfScope({
  dataSource,
  projection,
  deducedOutOfScope,
}: {
  dataSource: DataSource
  projection: PersonnesProjection | undefined
  deducedOutOfScope: BigNumber | undefined
}): Result<PassengerOutOfScope | undefined, DataSourceError> {
  if (projection === undefined) return ok(undefined)
  const { emissionsHorsPerimetreParVehicule } = projection
  const emissionsHorsPerimetre = projection.emissionsHorsPerimetre ?? deducedOutOfScope
  if (emissionsHorsPerimetreParVehicule !== undefined) {
    return ok({
      cars: emissionsHorsPerimetreParVehicule.voitures,
      twoWheelers: emissionsHorsPerimetreParVehicule.deuxRoues,
      buses: emissionsHorsPerimetreParVehicule.busCars,
    })
  }
  if (emissionsHorsPerimetre === undefined) return ok(undefined)
  return splitWithNationalKey({ dataSource, total: emissionsHorsPerimetre })
}

export { resolvePassengerOutOfScope }
