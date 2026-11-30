import { Result, ok } from 'neverthrow'
import type BigNumber from 'bignumber.js'
import { readConsumptionRatios, type ConsumptionRatios } from '../application/data/snbc3-poids-lourds/read-consumption-ratios.ts'
import { getGoodsTransport, type GoodsTransport } from '../application/data/transport-marchandises/get-goods-transport.ts'
import { toFreightState } from '../application/data/transport-marchandises/to-freight-state.ts'
import { toGoodsTransportAssumptions } from '../application/data/transport-marchandises/to-goods-transport-assumptions.ts'
import { computedStatusOf, ensureLevelComputed } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import type { DataSourceError } from '../domain/data-source.ts'
import { LEVER_LIMITS, type LeverLimit } from '../domain/lever-limits.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import { calculateElectrifiedShare, toElectrificationAssumptions } from '../levers/transport-marchandises-electrification/index.ts'
import { toReportModalAssumptions } from '../levers/transport-marchandises-report-modal/index.ts'
import { combineFreightLevers } from './combine-freight-levers.ts'
import type { ScenarioOutcome } from './combination.ts'
import type { ScenarioMarchandisesRequest } from './scenario-marchandises-request.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

// Source : choix de conception, non validé : les leviers du scénario Marchandises, dont le niveau du territoire doit être calculé pour que le scénario le soit
const SCENARIO_MARCHANDISES_LEVERS: readonly LeverId[] = [
  'transport_marchandises_sobriete_logistique',
  'transport_marchandises_report_modal',
  'transport_marchandises_efficacite',
  'transport_marchandises_electrification',
]

// Source : choix de conception, non validé : les limites de données des quatre leviers sont celles de la sobriété logistique, que les autres leviers citent (« celles de `transport_marchandises_sobriete_logistique` ») ; le scénario les annonce toujours, levier de sobriété demandé ou non
const DATA_LIMITS_REFERENCE = 'Limites des données'

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : le transport de marchandises suit l'évolution de la population, des consommations et des intensités carbone (mix électrique, biocarburant) ; le hors périmètre, essentiellement le transport non routier, ne suit que la population
const POPULATION_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population',
  effect:
    'Le résultat projeté suit la seule évolution de la population : la baisse de consommation des poids lourds, le mix électrique, les biocarburants et le hors périmètre, notamment le transport non routier, ne sont pas projetés',
}

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : la consommation des poids lourds suit les hypothèses nationales de la SNBC3 ; le ratio du tableur s'applique à chaque motorisation, ici seulement au facteur thermique (consommation du diesel) et au facteur électrique (consommation de l'électrique), choix de conception, non validé
const CONSUMPTION_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population et à la consommation des poids lourds',
  effect:
    'Le résultat projeté suit l’évolution de la population et la baisse de consommation des poids lourds, au ratio du diesel pour le thermique et de l’électrique pour le zéro émission, sans pondération par motorisation ; le mix électrique, les biocarburants et le hors périmètre, notamment le transport non routier, ne sont pas projetés',
}

// Source : choix de conception, non validé : les ratios sont annoncés à six décimales
const RATIO_DECIMAL_PLACES = 6

function toConsumptionAssumption({
  year,
  ratios,
}: {
  year: BigNumber | undefined
  ratios: ConsumptionRatios | undefined
}): AppliedAssumptions {
  if (year === undefined || ratios === undefined) return {}
  const source = `Hypothèses de la SNBC3 (run 3), feuille Transports : consommation moyenne réelle du parc roulant des poids lourds en ${year.toFixed()}, rapportée à 2023, interpolée linéairement entre deux années données`
  const limit =
    'Le tableur applique le ratio de chaque motorisation (diesel, gaz, électrique, hydrogène) ; le paquet applique celui du diesel au facteur thermique et celui de l’électrique au facteur électrique'
  return {
    thermalConsumptionRatio: {
      value: ratios.thermal.decimalPlaces(RATIO_DECIMAL_PLACES).toFixed(),
      source,
      limit,
    },
    electricConsumptionRatio: {
      value: ratios.electric.decimalPlaces(RATIO_DECIMAL_PLACES).toFixed(),
      source,
      limit,
    },
  }
}

function toPopulationAssumption(
  projection: ScenarioMarchandisesRequest['parameters']['projection'],
): AppliedAssumptions {
  if (projection === undefined) return {}
  return {
    populationEvolution: {
      value: projection.evolutionPopulation.toFixed(),
      source:
        'Valeur saisie : documentation fonctionnelle PlanET (juin 2026), 8.1.3 et 8.2.3, propose par défaut l’évolution de la population selon l’Insee, absente du paquet',
      limit:
        'Les t.km d’une région comptent la moitié des flux chargés et la moitié des flux déchargés (7.3.6.1) : leur évolution ne suit pas exactement celle de la population de la région',
    },
  }
}

function toMarchandisesAssumptions({
  goodsTransport,
  parameters,
  consumptionRatios,
}: {
  goodsTransport: GoodsTransport
  parameters: ScenarioMarchandisesRequest['parameters']
  consumptionRatios: ConsumptionRatios | undefined
}): AppliedAssumptions {
  const { reportModal, electrification } = parameters
  const reportModalAssumptions =
    reportModal === undefined
      ? {}
      : toReportModalAssumptions({
          goodsTransport,
          cyclologisticTonneKilometres: reportModal.tonnesKilometresCyclologistique?.toFixed(),
        })
  const electrificationAssumptions =
    electrification === undefined
      ? {}
      : toElectrificationAssumptions({
          goodsTransport,
          requestedElectrifiedShare: electrification.fractionParcElectrifieSupplementaire,
          electrifiedShare: calculateElectrifiedShare({
            requested: electrification.fractionParcElectrifieSupplementaire,
            zeroEmissionShare: goodsTransport.emissionFactors.zeroEmissionShare,
          }),
        })
  return {
    ...toGoodsTransportAssumptions(goodsTransport),
    ...reportModalAssumptions,
    ...electrificationAssumptions,
    ...toPopulationAssumption(parameters.projection),
    ...toConsumptionAssumption({ year: parameters.projection?.anneeHorizon, ratios: consumptionRatios }),
  }
}

function readConsumptionRatiosOf({
  dataSource,
  year,
}: {
  dataSource: EstimationContext['dataSource']
  year: BigNumber | undefined
}): Result<ConsumptionRatios | undefined, DataSourceError> {
  return year === undefined ? ok(undefined) : readConsumptionRatios({ dataSource, year })
}

function scopeLimitOf({
  hasProjection,
  consumptionRatios,
}: {
  hasProjection: boolean
  consumptionRatios: ConsumptionRatios | undefined
}): LeverLimit {
  if (!hasProjection) return WITHOUT_PROJECTION_LIMIT
  return consumptionRatios === undefined ? POPULATION_PROJECTION_LIMIT : CONSUMPTION_PROJECTION_LIMIT
}

function combineScenarioMarchandises({
  request,
  context,
}: {
  request: ScenarioMarchandisesRequest
  context: EstimationContext
}): Result<ScenarioOutcome, EstimationError> {
  const { territory, parameters } = request
  return Result.combine(
    SCENARIO_MARCHANDISES_LEVERS.map((lever) => computedStatusOf({ lever, level: territory.level })),
  ).andThen((statuses) =>
    ensureLevelComputed({ lever: 'transport_marchandises_sobriete_logistique', level: territory.level })
      .andThen((level) =>
        getGoodsTransport({ dataSource: context.dataSource, territory: { ...territory, level } }),
      )
      .andThen((goodsTransport) =>
        readConsumptionRatiosOf({ dataSource: context.dataSource, year: parameters.projection?.anneeHorizon }).map(
          (consumptionRatios) => {
            const combination = combineFreightLevers({
              state: toFreightState(goodsTransport),
              parameters,
              ...(consumptionRatios === undefined ? {} : { consumptionRatios }),
            })
            return {
              combination,
              statuses,
              appliedAssumptions: toMarchandisesAssumptions({ goodsTransport, parameters, consumptionRatios }),
              scopeLimit: scopeLimitOf({ hasProjection: combination.projection !== undefined, consumptionRatios }),
              liftedLimits: [DATA_LIMITS_REFERENCE],
              sharedLimits: LEVER_LIMITS.transport_marchandises_sobriete_logistique,
            }
          },
        ),
      ),
  )
}

export { combineScenarioMarchandises }
