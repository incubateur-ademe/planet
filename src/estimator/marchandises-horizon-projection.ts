import type BigNumber from 'bignumber.js'
import { Result, ok } from 'neverthrow'
import {
  readBiofuelEmissionFactorRatio,
  type BiofuelEmissionFactorRatio,
} from '../application/data/snbc3-poids-lourds/read-biofuel-emission-factor-ratio.ts'
import {
  readConsumptionRatios,
} from '../application/data/snbc3-poids-lourds/read-consumption-ratios.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { DataSource, DataSourceError } from '../domain/data-source.ts'
import { toBig } from '../domain/big-number.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'
import { NO_DECARBONATION } from './no-decarbonation.ts'

type HorizonOverrides = {
  readonly thermalConsumptionReduction: BigNumber | undefined
  readonly electricConsumptionReduction: BigNumber | undefined
  readonly biofuelIncrease: BigNumber | undefined
}

type HorizonProjection = {
  readonly consumption: { readonly thermal: BigNumber; readonly electric: BigNumber }
  readonly biofuel: BiofuelEmissionFactorRatio
  readonly overrides: HorizonOverrides
  readonly electricityDecarbonation: BigNumber | undefined
  readonly emissionFactorRatios: { readonly thermal: BigNumber; readonly electric: BigNumber }
}

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : la consommation des poids lourds et l'incorporation de biocarburants suivent les hypothèses nationales de la SNBC3 ; le ratio du tableur s'applique à chaque motorisation, ici seulement au facteur thermique (consommation du diesel) et au facteur électrique (consommation de l'électrique), choix de conception, non validé
const CONSUMPTION_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population, à la consommation des poids lourds et aux biocarburants',
  effect:
    'Le résultat projeté suit l’évolution de la population, la baisse de consommation des poids lourds, au ratio du diesel pour le thermique et de l’électrique pour le zéro émission, sans pondération par motorisation, et l’incorporation de biocarburants dans le diesel ; le mix électrique n’est pas projeté, et le hors périmètre, notamment le transport non routier, ne l’est que s’il est saisi (emissionsHorsPerimetre ou emissionsHorsPerimetreParVehicule)',
}

// Source : choix de conception, non validé : projection avec la décarbonation de l'électricité saisie, que la documentation (8.2.3) attend du CITEPA sur la base du mix électrique de la SNBC
const ELECTRICITY_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population, à la consommation des poids lourds, aux biocarburants et au mix électrique saisi',
  effect:
    'Le résultat projeté suit l’évolution de la population, la baisse de consommation des poids lourds, au ratio du diesel pour le thermique et de l’électrique pour le zéro émission, sans pondération par motorisation, l’incorporation de biocarburants dans le diesel et la baisse du facteur d’émission de l’électricité saisie par l’utilisateur ; le hors périmètre, notamment le transport non routier, n’est projeté que s’il est saisi (emissionsHorsPerimetre ou emissionsHorsPerimetreParVehicule)',
}

// Source : choix de conception, non validé : source annoncée d'une valeur de la SNBC3 remplacée par la saisie de la collectivité
const ENTERED_SOURCE = 'Valeur saisie, qui remplace celle de la SNBC3 (run 3) :'

// Source : choix de conception, non validé : limite annoncée d'une valeur de la SNBC3 remplacée par la saisie
const ENTERED_LIMIT =
  'La valeur saisie vaut pour le facteur thermique ou électrique du parc de poids lourds, sans pondération par motorisation'

// Source : choix de conception, non validé : les ratios sont annoncés à six décimales
const RATIO_DECIMAL_PLACES = 6

// Source : choix de conception, non validé : les taux d'incorporation sont annoncés en pourcentage
const PERCENT = 100

// Source : élément neutre de la multiplication, pour le facteur « 1 − décarbonation »
const ONE: BigNumber = toBig('1')

function toRatio({ reduction, fallback }: { reduction: BigNumber | undefined; fallback: BigNumber }): BigNumber {
  return reduction === undefined ? fallback : ONE.minus(reduction)
}

function readHorizonProjection({
  dataSource,
  year,
  decarbonation,
  overrides,
}: {
  dataSource: DataSource
  year: BigNumber | undefined
  decarbonation: BigNumber | undefined
  overrides: HorizonOverrides
}): Result<HorizonProjection | undefined, DataSourceError> {
  if (year === undefined) return ok(undefined)
  return Result.combine([
    readConsumptionRatios({ dataSource, year }),
    readBiofuelEmissionFactorRatio({ dataSource, year }),
  ]).map(([readConsumption, readBiofuel]) => {
    const electricityDecarbonation = decarbonation
    const electricityFactorRatio = ONE.minus(electricityDecarbonation ?? NO_DECARBONATION)
    const consumption = {
      thermal: toRatio({ reduction: overrides.thermalConsumptionReduction, fallback: readConsumption.thermal }),
      electric: toRatio({ reduction: overrides.electricConsumptionReduction, fallback: readConsumption.electric }),
    }
    const biofuel = {
      ...readBiofuel,
      ratio: toRatio({ reduction: overrides.biofuelIncrease, fallback: readBiofuel.ratio }),
    }
    return {
      consumption,
      biofuel,
      overrides,
      electricityDecarbonation,
      emissionFactorRatios: {
        thermal: consumption.thermal.times(biofuel.ratio),
        electric: consumption.electric.times(electricityFactorRatio),
      },
    }
  })
}

function toHorizonAssumptions({
  year,
  horizonProjection,
}: {
  year: BigNumber | undefined
  horizonProjection: HorizonProjection | undefined
}): AppliedAssumptions {
  if (year === undefined || horizonProjection === undefined) return {}
  const { consumption, biofuel, electricityDecarbonation, overrides } = horizonProjection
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
      source:
        overrides.thermalConsumptionReduction === undefined
          ? consumptionSource
          : `${ENTERED_SOURCE} baisseConsommationPoidsLourdsThermiques : baisse de la consommation du diesel des poids lourds à l’année d’horizon par rapport à 2023`,
      limit: overrides.thermalConsumptionReduction === undefined ? consumptionLimit : ENTERED_LIMIT,
    },
    electricConsumptionRatio: {
      value: consumption.electric.decimalPlaces(RATIO_DECIMAL_PLACES).toFixed(),
      source:
        overrides.electricConsumptionReduction === undefined
          ? consumptionSource
          : `${ENTERED_SOURCE} baisseConsommationPoidsLourdsElectriques : baisse de la consommation des poids lourds électriques à l’année d’horizon par rapport à 2023`,
      limit: overrides.electricConsumptionReduction === undefined ? consumptionLimit : ENTERED_LIMIT,
    },
    ...(electricityDecarbonation === undefined
      ? {}
      : {
          electricityDecarbonation: {
            value: electricityDecarbonation.decimalPlaces(RATIO_DECIMAL_PLACES).toFixed(),
            source: `Valeur saisie pour ${year.toFixed()} : baisse du facteur d’émission de l’électricité par rapport à 2023 ; documentation fonctionnelle PlanET (juin 2026), 8.1.3 : par défaut les hypothèses de la SNBC, calculées par le CITEPA, qui ne sont pas publiées`,
            limit:
              'Le tableur calcule l’évolution du facteur d’émission de l’électricité à partir du mix de production de la PPE et de la SNBC ; le paquet applique la baisse saisie, sans valeur par défaut',
          },
        }),
    biofuelEmissionFactorRatio: {
      value: biofuel.ratio.decimalPlaces(RATIO_DECIMAL_PLACES).toFixed(),
      source:
        overrides.biofuelIncrease === undefined
          ? `Hypothèses de la SNBC3 (run 3), feuille Transports : taux d'incorporation de biocarburants dans le diesel de ${referencePercent.toFixed()} % en 2023 et de ${horizonPercent.toFixed()} % en ${year.toFixed()} ; documentation fonctionnelle PlanET (juin 2026), 8.2.3 : facteur du diesel × (1 − (part cible − part actuelle))`
          : `${ENTERED_SOURCE} hausseIncorporationBiocarburants : hausse du taux d’incorporation de biocarburants dans le diesel entre 2023 et l’année d’horizon ; documentation fonctionnelle PlanET (juin 2026), 8.2.3 : facteur du diesel × (1 − (part cible − part actuelle))`,
      limit:
        overrides.biofuelIncrease === undefined
          ? 'Le tableur applique la formule au facteur d’émission du diesel ; le paquet l’applique au facteur thermique du parc, gaz compris, tel que lu dans les données'
          : ENTERED_LIMIT,
    },
  }
}

export {
  CONSUMPTION_PROJECTION_LIMIT,
  ELECTRICITY_PROJECTION_LIMIT,
  readHorizonProjection,
  toHorizonAssumptions,
}
export type { HorizonOverrides, HorizonProjection }
