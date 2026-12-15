import type BigNumber from 'bignumber.js'
import { Result } from 'neverthrow'
import { getGoodsTransport, type GoodsTransport } from '../application/data/transport-marchandises/get-goods-transport.ts'
import { toFreightState } from '../application/data/transport-marchandises/to-freight-state.ts'
import { toGoodsTransportAssumptions } from '../application/data/transport-marchandises/to-goods-transport-assumptions.ts'
import { computedStatusOf, ensureLevelComputed } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { toBig } from '../domain/big-number.ts'
import { calculateFreightEmissions } from '../domain/freight-transport.ts'
import { LEVER_LIMITS, type LeverLimit } from '../domain/lever-limits.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import { calculateElectrifiedShare, toElectrificationAssumptions } from '../levers/transport-marchandises-electrification/index.ts'
import { toReportModalAssumptions } from '../levers/transport-marchandises-report-modal/index.ts'
import { toOutput } from './chain-stages.ts'
import { combineFreightLevers, type FreightProjectionStage } from './combine-freight-levers.ts'
import { deduceOutOfScopeEmissions, toInventoryAssumptions, type ResolvedInventory } from './inventory-at-date.ts'
import { toTransportInventoryScope } from './inventory-scope-limits.ts'
import { resolveTransportInventoryAtDate } from './resolve-inventory-at-date.ts'
import { projectFreightOutOfScope, resolveFreightOutOfScope } from './resolve-freight-out-of-scope.ts'
import type { ScenarioOutcome } from './combination.ts'
import {
  CONSUMPTION_PROJECTION_LIMIT,
  ELECTRICITY_PROJECTION_LIMIT,
  readHorizonProjection,
  toHorizonAssumptions,
  type HorizonProjection,
} from './marchandises-horizon-projection.ts'
import type { ScenarioMarchandisesRequest } from './scenario-marchandises-request.ts'
import { NO_DECARBONATION } from './no-decarbonation.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

type MarchandisesProjection = NonNullable<ScenarioMarchandisesRequest['parameters']['projection']>

// Source : choix de conception, non validé : les leviers du scénario Marchandises, dont le niveau du territoire doit être calculé pour que le scénario le soit
const SCENARIO_MARCHANDISES_LEVERS: readonly LeverId[] = [
  'transport_marchandises_sobriete_logistique',
  'transport_marchandises_report_modal',
  'transport_marchandises_efficacite',
  'transport_marchandises_electrification',
]

// Source : choix de conception, non validé : les limites de données des quatre leviers sont celles de la sobriété logistique, que les autres leviers citent (« celles de `transport_marchandises_sobriete_logistique` ») ; le scénario les annonce toujours, levier de sobriété demandé ou non
const DATA_LIMITS_REFERENCE = 'Limites des données'

// Source : choix de conception, non validé : sans projection, les facteurs d'émission ne sont pas projetés, ce que les rapports neutres expriment
const NEUTRAL_RATIOS = { thermal: toBig('1'), electric: toBig('1') }

// Source : feuille Scénario global transport du tableur PlanET, « Identification et variation du hors périmètre » (lignes 244 à 253) : chaque type de véhicule suit sa propre chaîne d'évolutions
const OUT_OF_SCOPE_CHAIN =
  'feuille Scénario global transport, « Identification et variation du hors périmètre » : les véhicules utilitaires légers suivent la population, la baisse de consommation des voitures thermiques (colonne N, SNBC3) et les biocarburants du diesel ; les poids lourds, la population, la baisse de consommation et les biocarburants ; le non routier, la seule population'

// Source : documentation fonctionnelle PlanET (juin 2026), 8.3 : « Par défaut, PlanET propose la répartition au niveau national » ; émissions du transport de la SNBC3 en 2023, Hexagone (jeu snbc3-emissions-transport), sans les poids lourds, dans le périmètre des leviers
const OUT_OF_SCOPE_KEY_SOURCE =
  'réparti avec la clé nationale de la SNBC3 en 2023 (véhicules utilitaires légers 71,81 %, non routier 28,19 %), les poids lourds étant dans le périmètre des leviers'

// Source : choix de conception, non validé : limite annoncée du hors périmètre saisi des marchandises
const OUT_OF_SCOPE_LIMIT =
  'Les véhicules utilitaires légers suivent la baisse de consommation des voitures thermiques, comme le tableur, faute de série propre. Les poids lourds suivent le ratio du diesel et les biocarburants du diesel. La documentation (8.2.3) ne retient que la population pour ce hors périmètre ; le paquet suit le tableur'

// Source : choix de conception, non validé : limite annoncée de la répartition d'un total par la clé nationale
const OUT_OF_SCOPE_KEY_LIMIT =
  'La répartition nationale peut s’écarter de celle du territoire, que la collectivité peut saisir dans emissionsHorsPerimetreParVehicule'

// Source : choix de conception, non validé : source annoncée du hors périmètre déduit de l'inventaire à date
const DEDUCED_OUT_OF_SCOPE_SOURCE = 'Déduit de l’inventaire à date saisi (inventaireADate), moins la part calculée par les leviers'

function toDeducedOutOfScopeAssumptions({
  projection,
  deducedOutOfScope,
}: {
  projection: ScenarioMarchandisesRequest['parameters']['projection']
  deducedOutOfScope: BigNumber | undefined
}): AppliedAssumptions {
  if (projection === undefined || deducedOutOfScope === undefined) return {}
  return {
    outOfScopeEmissions: {
      value: toOutput(deducedOutOfScope),
      source: `${DEDUCED_OUT_OF_SCOPE_SOURCE}, ${OUT_OF_SCOPE_KEY_SOURCE} ; ${OUT_OF_SCOPE_CHAIN}`,
      limit: `${OUT_OF_SCOPE_LIMIT}. ${OUT_OF_SCOPE_KEY_LIMIT}`,
    },
  }
}

function toFreightOutOfScopeAssumptions(projection: MarchandisesProjection): AppliedAssumptions {
  const { emissionsHorsPerimetre, emissionsHorsPerimetreParVehicule } = projection
  if (emissionsHorsPerimetreParVehicule !== undefined) {
    const { vul, poidsLourds, nonRoutier } = emissionsHorsPerimetreParVehicule
    return {
      outOfScopeEmissions: {
        value: `véhicules utilitaires légers ${vul.toFixed()}, poids lourds ${poidsLourds.toFixed()}, non routier ${nonRoutier.toFixed()}`,
        source: `Valeurs saisies par type de véhicule, tirées de l’inventaire du territoire hors du périmètre des leviers ; ${OUT_OF_SCOPE_CHAIN}`,
        limit: OUT_OF_SCOPE_LIMIT,
      },
    }
  }
  if (emissionsHorsPerimetre === undefined) return {}
  return {
    outOfScopeEmissions: {
      value: emissionsHorsPerimetre.toFixed(),
      source: `Valeur saisie, tirée de l’inventaire du territoire hors du périmètre des leviers, ${OUT_OF_SCOPE_KEY_SOURCE} ; ${OUT_OF_SCOPE_CHAIN}`,
      limit: `${OUT_OF_SCOPE_LIMIT}. ${OUT_OF_SCOPE_KEY_LIMIT}`,
    },
  }
}

function toPopulationAssumption(
  projection: ScenarioMarchandisesRequest['parameters']['projection'],
): AppliedAssumptions {
  if (projection === undefined) return {}
  return {
    ...toFreightOutOfScopeAssumptions(projection),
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
  horizonProjection,
  deducedOutOfScope,
  inventory,
}: {
  goodsTransport: GoodsTransport
  parameters: ScenarioMarchandisesRequest['parameters']
  horizonProjection: HorizonProjection | undefined
  deducedOutOfScope: BigNumber | undefined
  inventory: ResolvedInventory | undefined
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
    ...toHorizonAssumptions({ year: parameters.projection?.anneeHorizon, horizonProjection }),
    ...toInventoryAssumptions(inventory, toTransportInventoryScope(inventory)),
    ...toDeducedOutOfScopeAssumptions({ projection: parameters.projection, deducedOutOfScope }),
  }
}

function toProjectionStages(horizonProjection: HorizonProjection | undefined): readonly FreightProjectionStage[] {
  if (horizonProjection === undefined) return []
  const { consumption, electricityDecarbonation, emissionFactorRatios } = horizonProjection
  const electricityFactorRatio = NEUTRAL_RATIOS.electric.minus(electricityDecarbonation ?? NO_DECARBONATION)
  return [
    { evolution: 'population', applied: true, ratios: NEUTRAL_RATIOS },
    { evolution: 'vehicle_consumption', applied: true, ratios: consumption },
    {
      evolution: 'electricity_mix',
      applied: electricityDecarbonation !== undefined,
      ratios: { thermal: consumption.thermal, electric: consumption.electric.times(electricityFactorRatio) },
    },
    { evolution: 'biofuels', applied: true, ratios: emissionFactorRatios },
  ]
}

function scopeLimitOf({
  hasProjection,
  horizonProjection,
}: {
  hasProjection: boolean
  horizonProjection: HorizonProjection | undefined
}): LeverLimit {
  if (!hasProjection) return WITHOUT_PROJECTION_LIMIT
  return horizonProjection?.electricityDecarbonation === undefined
    ? CONSUMPTION_PROJECTION_LIMIT
    : ELECTRICITY_PROJECTION_LIMIT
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
        Result.combine([
          getGoodsTransport({ dataSource: context.dataSource, territory: { ...territory, level } }),
          resolveTransportInventoryAtDate({
            dataSource: context.dataSource,
            territory: { ...territory, level },
            inventaireADate: parameters.inventaireADate,
            mode: 'freight',
          }),
        ]),
      )
      .andThen(([goodsTransport, inventory]) => {
        const deducedOutOfScope = deduceOutOfScopeEmissions({
          inventory,
          leverScopeEmissions: calculateFreightEmissions(toFreightState(goodsTransport)),
        })
        return Result.combine([
          readHorizonProjection({
            dataSource: context.dataSource,
            year: parameters.projection?.anneeHorizon,
            decarbonation: parameters.projection?.decarbonationElectricite,
          }),
          resolveFreightOutOfScope({ dataSource: context.dataSource, projection: parameters.projection, deducedOutOfScope }),
        ]).map(
          ([horizonProjection, outOfScope]) => {
            const combination = combineFreightLevers({
              state: toFreightState(goodsTransport),
              parameters,
              emissionFactorRatios: horizonProjection?.emissionFactorRatios ?? NEUTRAL_RATIOS,
              projectionStages: toProjectionStages(horizonProjection),
              outOfScopeEmissions:
                outOfScope === undefined || horizonProjection === undefined
                  ? undefined
                  : projectFreightOutOfScope({
                      outOfScope,
                      consumptionRatio: horizonProjection.consumption.thermal,
                      biofuelRatio: horizonProjection.biofuel.ratio,
                    }),
              inventory,
            })
            return {
              combination,
              statuses,
              appliedAssumptions: toMarchandisesAssumptions({ goodsTransport, parameters, horizonProjection, deducedOutOfScope, inventory }),
              scopeLimit: scopeLimitOf({ hasProjection: combination.projection !== undefined, horizonProjection }),
              liftedLimits: [DATA_LIMITS_REFERENCE],
              sharedLimits: LEVER_LIMITS.transport_marchandises_sobriete_logistique,
            }
          },
        )
      }),
  )
}

export { combineScenarioMarchandises }
