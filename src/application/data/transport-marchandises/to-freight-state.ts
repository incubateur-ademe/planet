import { createFreightState, type FreightState } from '../../../domain/freight-transport.ts'
import type { GoodsTransport } from './get-goods-transport.ts'

function toFreightState(goodsTransport: GoodsTransport): FreightState {
  return createFreightState({
    tonneKilometres: goodsTransport.inputs.tonneKilometres,
    emissionFactors: goodsTransport.emissionFactors,
  })
}

export { toFreightState }
