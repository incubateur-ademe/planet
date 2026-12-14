import type BigNumber from 'bignumber.js'
import { ok, type Result } from 'neverthrow'
import { readTransportEmissions } from '../application/data/snbc3-emissions-transport/read-transport-emissions.ts'
import { readCarThermalConsumptionReduction } from '../application/data/snbc3-hypotheses-nationales/read-passenger-defaults.ts'
import { sum, toBig } from '../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../domain/data-source.ts'
import type { ScenarioMarchandisesRequest } from './scenario-marchandises-request.ts'

type FreightOutOfScopeEmissions = {
  readonly lightCommercialVehicles: BigNumber
  readonly heavyGoodsVehicles: BigNumber
  readonly nonRoad: BigNumber
}

type FreightOutOfScope = FreightOutOfScopeEmissions & {
  readonly lightCommercialVehicleConsumptionRatio: BigNumber
}

type MarchandisesProjection = NonNullable<ScenarioMarchandisesRequest['parameters']['projection']>

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : le hors périmètre des marchandises est « essentiellement les émissions du transport de marchandises non routier » ; les poids lourds sont dans le périmètre des leviers, la clé nationale ne leur attribue rien (choix de conception, non validé)
const NO_HEAVY_GOODS_VEHICLES: BigNumber = toBig('0')

// Source : élément neutre de la soustraction « 1 − baisse » du ratio de consommation
const ONE: BigNumber = toBig('1')

function splitWithNationalKey({
  dataSource,
  total,
}: {
  dataSource: DataSource
  total: BigNumber
}): Result<FreightOutOfScopeEmissions, DataSourceError> {
  return readTransportEmissions({ dataSource, categories: ['vul', 'non_routier'] }).map((national) => {
    const nationalTotal = sum([national.vul, national.non_routier])
    const shareOf = (emissions: BigNumber): BigNumber => {
      const share = emissions.dividedBy(nationalTotal)
      return total.times(share)
    }
    return {
      lightCommercialVehicles: shareOf(national.vul),
      heavyGoodsVehicles: NO_HEAVY_GOODS_VEHICLES,
      nonRoad: shareOf(national.non_routier),
    }
  })
}

function resolveOutOfScopeEmissions({
  dataSource,
  projection,
  deducedOutOfScope,
}: {
  dataSource: DataSource
  projection: MarchandisesProjection
  deducedOutOfScope: BigNumber | undefined
}): Result<FreightOutOfScopeEmissions | undefined, DataSourceError> {
  const { emissionsHorsPerimetreParVehicule } = projection
  const emissionsHorsPerimetre = projection.emissionsHorsPerimetre ?? deducedOutOfScope
  if (emissionsHorsPerimetreParVehicule !== undefined) {
    return ok({
      lightCommercialVehicles: emissionsHorsPerimetreParVehicule.vul,
      heavyGoodsVehicles: emissionsHorsPerimetreParVehicule.poidsLourds,
      nonRoad: emissionsHorsPerimetreParVehicule.nonRoutier,
    })
  }
  if (emissionsHorsPerimetre === undefined) return ok(undefined)
  return splitWithNationalKey({ dataSource, total: emissionsHorsPerimetre })
}

function readLightCommercialVehicleConsumptionRatio({
  dataSource,
  projection,
}: {
  dataSource: DataSource
  projection: MarchandisesProjection
}): Result<BigNumber, DataSourceError> {
  return readCarThermalConsumptionReduction({ dataSource, year: projection.anneeHorizon }).map((carReduction) =>
    ONE.minus(carReduction),
  )
}

function resolveFreightOutOfScope({
  dataSource,
  projection,
  deducedOutOfScope,
}: {
  dataSource: DataSource
  projection: MarchandisesProjection | undefined
  deducedOutOfScope: BigNumber | undefined
}): Result<FreightOutOfScope | undefined, DataSourceError> {
  if (projection === undefined) return ok(undefined)
  return resolveOutOfScopeEmissions({ dataSource, projection, deducedOutOfScope }).andThen((emissions) =>
    emissions === undefined
      ? ok(undefined)
      : readLightCommercialVehicleConsumptionRatio({ dataSource, projection }).map((ratio) => ({
          ...emissions,
          lightCommercialVehicleConsumptionRatio: ratio,
        })),
  )
}

function projectFreightOutOfScope({
  outOfScope,
  consumptionRatio,
  biofuelRatio,
}: {
  outOfScope: FreightOutOfScope
  consumptionRatio: BigNumber
  biofuelRatio: BigNumber
}): BigNumber {
  const heavyRatio = consumptionRatio.times(biofuelRatio)
  const lightRatio = outOfScope.lightCommercialVehicleConsumptionRatio.times(biofuelRatio)
  return sum([
    outOfScope.lightCommercialVehicles.times(lightRatio),
    outOfScope.heavyGoodsVehicles.times(heavyRatio),
    outOfScope.nonRoad,
  ])
}

export { projectFreightOutOfScope, resolveFreightOutOfScope }
export type { FreightOutOfScope }
