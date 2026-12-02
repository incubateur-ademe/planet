import type BigNumber from 'bignumber.js'
import { Result } from 'neverthrow'
import { toBig } from '../../../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../../../domain/data-source.ts'
import { readBiofuelEmissionFactorRatio } from '../snbc3-poids-lourds/read-biofuel-emission-factor-ratio.ts'
import { readConsumptionRatios } from '../snbc3-poids-lourds/read-consumption-ratios.ts'
import { readNationalAssumption, type NationalSeries } from './read-national-assumption.ts'

type PassengerNationalDefaults = {
  readonly carThermalConsumptionReduction: BigNumber
  readonly carElectricConsumptionReduction: BigNumber
  readonly busThermalConsumptionReduction: BigNumber
  readonly busElectricConsumptionReduction: BigNumber
  readonly busGasConsumptionReduction: BigNumber
  readonly carBiofuelReduction: BigNumber
  readonly busBiofuelReduction: BigNumber
  readonly twoWheelerBiofuelReduction: BigNumber
}

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports : les séries des voitures sont données à partir de 2023, année de référence
const REFERENCE_YEAR = toBig('2023')

// Source : élément neutre de la soustraction « 1 − ratio » et de la moyenne de deux hausses
const ONE: BigNumber = toBig('1')

// Source : choix de conception, non validé : la hausse de l'incorporation de biocarburants dans le carburant des voitures est la moyenne de celles de l'essence et du diesel, le paquet ne distinguant pas les deux dans le parc thermique
const TWO: BigNumber = toBig('2')

function readConsumptionReduction({
  dataSource,
  series,
  year,
}: {
  dataSource: DataSource
  series: NationalSeries
  year: BigNumber
}): Result<BigNumber, DataSourceError> {
  return Result.combine([
    readNationalAssumption({ dataSource, series, year }),
    readNationalAssumption({ dataSource, series, year: REFERENCE_YEAR }),
  ]).map(([horizon, reference]) => {
    const ratio = horizon.dividedBy(reference)
    return ONE.minus(ratio)
  })
}

function readCarThermalConsumptionReduction({
  dataSource,
  year,
}: {
  dataSource: DataSource
  year: BigNumber
}): Result<BigNumber, DataSourceError> {
  return readConsumptionReduction({ dataSource, series: 'vp_thermal_kwh_per_100km', year })
}

function readPassengerNationalDefaults({
  dataSource,
  year,
}: {
  dataSource: DataSource
  year: BigNumber
}): Result<PassengerNationalDefaults, DataSourceError> {
  return Result.combine([
    readCarThermalConsumptionReduction({ dataSource, year }),
    readConsumptionReduction({ dataSource, series: 'vp_electric_kwh_per_100km', year }),
    readConsumptionRatios({ dataSource, year }),
    readBiofuelEmissionFactorRatio({ dataSource, year }),
    readNationalAssumption({ dataSource, series: 'biofuel_gasoline_share', year }),
    readNationalAssumption({ dataSource, series: 'biofuel_gasoline_share', year: REFERENCE_YEAR }),
  ]).map(([carThermal, carElectric, heavyRatios, dieselBiofuel, gasolineShare, gasolineReferenceShare]) => {
    const dieselIncrease = ONE.minus(dieselBiofuel.ratio)
    const gasolineIncrease = gasolineShare.minus(gasolineReferenceShare)
    const increaseSum = gasolineIncrease.plus(dieselIncrease)
    return {
      carThermalConsumptionReduction: carThermal,
      carElectricConsumptionReduction: carElectric,
      busThermalConsumptionReduction: ONE.minus(heavyRatios.thermal),
      busElectricConsumptionReduction: ONE.minus(heavyRatios.electric),
      busGasConsumptionReduction: ONE.minus(heavyRatios.gas),
      carBiofuelReduction: increaseSum.dividedBy(TWO),
      busBiofuelReduction: dieselIncrease,
      twoWheelerBiofuelReduction: gasolineIncrease,
    }
  })
}

export { readCarThermalConsumptionReduction, readPassengerNationalDefaults }
export type { PassengerNationalDefaults }
