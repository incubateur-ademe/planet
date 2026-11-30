import { Result } from 'neverthrow'
import { getGoodsTransport, type GoodsTransport } from '../application/data/transport-marchandises/get-goods-transport.ts'
import { toFreightState } from '../application/data/transport-marchandises/to-freight-state.ts'
import { toGoodsTransportAssumptions } from '../application/data/transport-marchandises/to-goods-transport-assumptions.ts'
import { computedStatusOf, ensureLevelComputed } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { LEVER_LIMITS } from '../domain/lever-limits.ts'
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

function toMarchandisesAssumptions({
  goodsTransport,
  parameters,
}: {
  goodsTransport: GoodsTransport
  parameters: ScenarioMarchandisesRequest['parameters']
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
  }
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
      .map((goodsTransport) => ({
        combination: combineFreightLevers({ state: toFreightState(goodsTransport), parameters }),
        statuses,
        appliedAssumptions: toMarchandisesAssumptions({ goodsTransport, parameters }),
        scopeLimit: WITHOUT_PROJECTION_LIMIT,
        liftedLimits: [DATA_LIMITS_REFERENCE],
        sharedLimits: LEVER_LIMITS.transport_marchandises_sobriete_logistique,
      })),
  )
}

export { combineScenarioMarchandises }
