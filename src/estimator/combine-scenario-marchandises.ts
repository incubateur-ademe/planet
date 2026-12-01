import { Result } from 'neverthrow'
import { getGoodsTransport, type GoodsTransport } from '../application/data/transport-marchandises/get-goods-transport.ts'
import { toFreightState } from '../application/data/transport-marchandises/to-freight-state.ts'
import { toGoodsTransportAssumptions } from '../application/data/transport-marchandises/to-goods-transport-assumptions.ts'
import { computedStatusOf, ensureLevelComputed } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { toBig } from '../domain/big-number.ts'
import { LEVER_LIMITS, type LeverLimit } from '../domain/lever-limits.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import { calculateElectrifiedShare, toElectrificationAssumptions } from '../levers/transport-marchandises-electrification/index.ts'
import { toReportModalAssumptions } from '../levers/transport-marchandises-report-modal/index.ts'
import { combineFreightLevers } from './combine-freight-levers.ts'
import { toOutOfScopeAssumptions } from './out-of-scope-assumption.ts'
import type { ScenarioOutcome } from './combination.ts'
import {
  CONSUMPTION_PROJECTION_LIMIT,
  ELECTRICITY_PROJECTION_LIMIT,
  readHorizonProjection,
  toHorizonAssumptions,
  type HorizonProjection,
} from './marchandises-horizon-projection.ts'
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

// Source : choix de conception, non validé : sans projection, les facteurs d'émission ne sont pas projetés, ce que les rapports neutres expriment
const NEUTRAL_RATIOS = { thermal: toBig('1'), electric: toBig('1') }

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : « pour l'évolution des émissions hors périmètre, uniquement l'évolution de la population » (transport non routier)
const OUT_OF_SCOPE_SOURCE =
  'Valeur saisie : émissions de l’inventaire du territoire hors du périmètre des leviers, essentiellement le transport de marchandises non routier ; documentation fonctionnelle PlanET (juin 2026), 8.2.3 : projetées avec la population seule'

// Source : choix de conception, non validé : limite annoncée du hors périmètre saisi des marchandises
const OUT_OF_SCOPE_LIMIT =
  'Suit la seule population, ni l’efficacité des moyens de transport ni l’intensité carbone des vecteurs'

function toPopulationAssumption(
  projection: ScenarioMarchandisesRequest['parameters']['projection'],
): AppliedAssumptions {
  if (projection === undefined) return {}
  return {
    ...toOutOfScopeAssumptions({
      emissions: projection.emissionsHorsPerimetre,
      source: OUT_OF_SCOPE_SOURCE,
      limit: OUT_OF_SCOPE_LIMIT,
    }),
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
}: {
  goodsTransport: GoodsTransport
  parameters: ScenarioMarchandisesRequest['parameters']
  horizonProjection: HorizonProjection | undefined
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
  }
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
        getGoodsTransport({ dataSource: context.dataSource, territory: { ...territory, level } }),
      )
      .andThen((goodsTransport) =>
        readHorizonProjection({
          dataSource: context.dataSource,
          year: parameters.projection?.anneeHorizon,
          decarbonation: parameters.projection?.decarbonationElectricite,
          overrides: {
            thermalConsumptionReduction: parameters.projection?.baisseConsommationPoidsLourdsThermiques,
            electricConsumptionReduction: parameters.projection?.baisseConsommationPoidsLourdsElectriques,
            biofuelIncrease: parameters.projection?.hausseIncorporationBiocarburants,
          },
        }).map(
          (horizonProjection) => {
            const combination = combineFreightLevers({
              state: toFreightState(goodsTransport),
              parameters,
              emissionFactorRatios: horizonProjection?.emissionFactorRatios ?? NEUTRAL_RATIOS,
            })
            return {
              combination,
              statuses,
              appliedAssumptions: toMarchandisesAssumptions({ goodsTransport, parameters, horizonProjection }),
              scopeLimit: scopeLimitOf({ hasProjection: combination.projection !== undefined, horizonProjection }),
              liftedLimits: [DATA_LIMITS_REFERENCE],
              sharedLimits: LEVER_LIMITS.transport_marchandises_sobriete_logistique,
            }
          },
        ),
      ),
  )
}

export { combineScenarioMarchandises }
