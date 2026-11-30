import type { Result } from 'neverthrow'
import { getGoodsTransport } from '../../application/data/transport-marchandises/get-goods-transport.ts'
import { toFreightState } from '../../application/data/transport-marchandises/to-freight-state.ts'
import type { EstimationContext } from '../../application/estimate/estimation-context.ts'
import {
  toEstimateResult,
  type EstimateResult,
} from '../../application/estimate/estimate-result.ts'
import type { DataSourceError } from '../../domain/data-source.ts'
import { calculateElectrifiedShare } from './apply-transport-marchandises-electrification.ts'
import { calculateTransportMarchandisesElectrificationReduction } from './calculate-transport-marchandises-electrification-reduction.ts'
import { toAppliedAssumptions } from './to-applied-assumptions.ts'
import type { TransportMarchandisesElectrificationRequest } from './transport-marchandises-electrification-request.ts'

function estimate(
  { territory, parameters }: TransportMarchandisesElectrificationRequest,
  { dataSource }: EstimationContext,
): Result<EstimateResult, DataSourceError> {
  return getGoodsTransport({ dataSource, territory }).map((goodsTransport) => {
    const requestedElectrifiedShare = parameters.fractionParcElectrifieSupplementaire
    const electrifiedShare = calculateElectrifiedShare({
      requested: requestedElectrifiedShare,
      zeroEmissionShare: goodsTransport.emissionFactors.zeroEmissionShare,
    })
    return toEstimateResult(
      calculateTransportMarchandisesElectrificationReduction({
        state: toFreightState(goodsTransport),
        requestedElectrifiedShare,
      }),
      toAppliedAssumptions({ goodsTransport, requestedElectrifiedShare, electrifiedShare }),
    )
  })
}

export { estimate }
