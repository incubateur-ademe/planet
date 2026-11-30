import { describe, expect, it } from 'vitest'
import { calculateRoadEmissionFactor } from '../../../domain/freight-transport.ts'
import { calculateHeavyVehicleEmissionFactors } from '../../../domain/heavy-vehicle-emission-factor.ts'
import { quantity } from '../../../domain/units.ts'
import type { GoodsTransport } from './get-goods-transport.ts'
import { toFreightState } from './to-freight-state.ts'

const inputs = {
  tonneKilometres: quantity<'TonneKilometres'>('25488100000'),
  heavyVehicleFleet: quantity<'Vehicles'>('69498'),
  zeroEmissionFleet: quantity<'Vehicles'>('341'),
  dieselEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.854763056935278'),
  dieselUnclassifiedShare: quantity<'Fraction'>('0.033778476041'),
}

const goodsTransport: GoodsTransport = {
  inputs,
  emissionFactors: calculateHeavyVehicleEmissionFactors(inputs),
}

describe('toFreightState', () => {
  it('part des t.km routières de la région et du parc lu', () => {
    const state = toFreightState(goodsTransport)
    expect(state.roadTonneKilometres.toFixed()).toBe('25488100000')
    expect(state.zeroEmissionShare.toFixed()).toBe(goodsTransport.emissionFactors.zeroEmissionShare.toFixed())
  })

  it('redonne le facteur moyen du parc lu : thermique et électrique pondérés par leur part', () => {
    const state = toFreightState(goodsTransport)
    expect(calculateRoadEmissionFactor(state).toFixed()).toBe(goodsTransport.emissionFactors.mixed.toFixed())
  })
})
