import type BigNumber from 'bignumber.js'
import { Result, ok } from 'neverthrow'
import {
  readBiofuelEmissionFactorRatio,
  type BiofuelEmissionFactorRatio,
} from '../application/data/snbc3-poids-lourds/read-biofuel-emission-factor-ratio.ts'
import {
  readConsumptionRatios,
  type ConsumptionRatios,
} from '../application/data/snbc3-poids-lourds/read-consumption-ratios.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { DataSource, DataSourceError } from '../domain/data-source.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'

type HorizonProjection = {
  readonly consumption: ConsumptionRatios
  readonly biofuel: BiofuelEmissionFactorRatio
  readonly emissionFactorRatios: { readonly thermal: BigNumber; readonly electric: BigNumber }
}

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : la consommation des poids lourds et l'incorporation de biocarburants suivent les hypothèses nationales de la SNBC3 ; le ratio du tableur s'applique à chaque motorisation, ici seulement au facteur thermique (consommation du diesel) et au facteur électrique (consommation de l'électrique), choix de conception, non validé
const CONSUMPTION_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population, à la consommation des poids lourds et aux biocarburants',
  effect:
    'Le résultat projeté suit l’évolution de la population, la baisse de consommation des poids lourds, au ratio du diesel pour le thermique et de l’électrique pour le zéro émission, sans pondération par motorisation, et l’incorporation de biocarburants dans le diesel ; le mix électrique et le hors périmètre, notamment le transport non routier, ne sont pas projetés',
}

// Source : choix de conception, non validé : les ratios sont annoncés à six décimales
const RATIO_DECIMAL_PLACES = 6

// Source : choix de conception, non validé : les taux d'incorporation sont annoncés en pourcentage
const PERCENT = 100

function readHorizonProjection({
  dataSource,
  year,
}: {
  dataSource: DataSource
  year: BigNumber | undefined
}): Result<HorizonProjection | undefined, DataSourceError> {
  if (year === undefined) return ok(undefined)
  return Result.combine([
    readConsumptionRatios({ dataSource, year }),
    readBiofuelEmissionFactorRatio({ dataSource, year }),
  ]).map(([consumption, biofuel]) => ({
    consumption,
    biofuel,
    emissionFactorRatios: {
      thermal: consumption.thermal.times(biofuel.ratio),
      electric: consumption.electric,
    },
  }))
}

function toHorizonAssumptions({
  year,
  horizonProjection,
}: {
  year: BigNumber | undefined
  horizonProjection: HorizonProjection | undefined
}): AppliedAssumptions {
  if (year === undefined || horizonProjection === undefined) return {}
  const { consumption, biofuel } = horizonProjection
  const consumptionSource = `Hypothèses de la SNBC3 (run 3), feuille Transports : consommation moyenne réelle du parc roulant des poids lourds en ${year.toFixed()}, rapportée à 2023, interpolée linéairement entre deux années données`
  const consumptionLimit =
    'Le tableur applique le ratio de chaque motorisation (diesel, gaz, électrique, hydrogène) ; le paquet applique celui du diesel au facteur thermique et celui de l’électrique au facteur électrique'
  const referenceShare = biofuel.referenceIncorporation.times(PERCENT)
  const horizonShare = biofuel.horizonIncorporation.times(PERCENT)
  const referencePercent = referenceShare.decimalPlaces(RATIO_DECIMAL_PLACES)
  const horizonPercent = horizonShare.decimalPlaces(RATIO_DECIMAL_PLACES)
  return {
    thermalConsumptionRatio: {
      value: consumption.thermal.decimalPlaces(RATIO_DECIMAL_PLACES).toFixed(),
      source: consumptionSource,
      limit: consumptionLimit,
    },
    electricConsumptionRatio: {
      value: consumption.electric.decimalPlaces(RATIO_DECIMAL_PLACES).toFixed(),
      source: consumptionSource,
      limit: consumptionLimit,
    },
    biofuelEmissionFactorRatio: {
      value: biofuel.ratio.decimalPlaces(RATIO_DECIMAL_PLACES).toFixed(),
      source: `Hypothèses de la SNBC3 (run 3), feuille Transports : taux d'incorporation de biocarburants dans le diesel de ${referencePercent.toFixed()} % en 2023 et de ${horizonPercent.toFixed()} % en ${year.toFixed()} ; documentation fonctionnelle PlanET (juin 2026), 8.2.3 : facteur du diesel × (1 − (part cible − part actuelle))`,
      limit:
        'Le tableur applique la formule au facteur d’émission du diesel ; le paquet l’applique au facteur thermique du parc, tel que lu dans les données',
    },
  }
}

export { CONSUMPTION_PROJECTION_LIMIT, readHorizonProjection, toHorizonAssumptions }
export type { HorizonProjection }
