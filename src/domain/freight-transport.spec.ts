import { describe, expect, it } from 'vitest'
import { toBig } from './big-number.ts'
import {
  calculateFreightEmissions,
  calculateFreightEmissionsReduction,
  calculateRoadEmissionFactor,
  createFreightState,
  scaleFreightEmissionFactors,
  scaleFreightTransport,
  type FreightState,
} from './freight-transport.ts'
import { quantity } from './units.ts'

const STATE: FreightState = {
  roadTonneKilometres: quantity<'TonneKilometres'>('1000000'),
  railTonneKilometres: quantity<'TonneKilometres'>('0'),
  waterwayTonneKilometres: quantity<'TonneKilometres'>('0'),
  thermalEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.08'),
  electricEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.0467'),
  zeroEmissionShare: quantity<'Fraction'>('0.25'),
  railEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.006442462'),
  waterwayEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.0206283'),
}

describe('createFreightState', () => {
  it('part du transport routier seul, avec les facteurs du parc et des autres modes', () => {
    const state = createFreightState({
      tonneKilometres: quantity<'TonneKilometres'>('1000000'),
      emissionFactors: {
        thermal: quantity<'KgCo2ePerTonneKilometre'>('0.08'),
        mixed: quantity<'KgCo2ePerTonneKilometre'>('0.071675'),
        zeroEmissionShare: quantity<'Fraction'>('0.25'),
      },
    })
    expect({
      road: state.roadTonneKilometres.toFixed(),
      rail: state.railTonneKilometres.toFixed(),
      waterway: state.waterwayTonneKilometres.toFixed(),
      thermal: state.thermalEmissionFactor.toFixed(),
      electric: state.electricEmissionFactor.toFixed(),
      zeroEmissionShare: state.zeroEmissionShare.toFixed(),
      railFactor: state.railEmissionFactor.toFixed(),
      waterwayFactor: state.waterwayEmissionFactor.toFixed(),
    }).toEqual({
      road: '1000000',
      rail: '0',
      waterway: '0',
      thermal: '0.08',
      electric: '0.0314758',
      zeroEmissionShare: '0.25',
      railFactor: '0.006442462',
      waterwayFactor: '0.0206283',
    })
  })
})

describe('calculateRoadEmissionFactor', () => {
  it('pondère le thermique et l’électrique par leur part du parc : 0,08 × 75 % + 0,0467 × 25 % = 0,071675', () => {
    expect(calculateRoadEmissionFactor(STATE).toFixed()).toBe('0.071675')
  })

  it('vaut le facteur thermique quand aucun véhicule n’est à zéro émission', () => {
    const allThermal = { ...STATE, zeroEmissionShare: quantity<'Fraction'>('0') }
    expect(calculateRoadEmissionFactor(allThermal).toFixed()).toBe('0.08')
  })
})

describe('calculateFreightEmissions', () => {
  it('mesure la route : 1 000 000 t.km à 0,071675 kgCO2e/t.km, soit 71,675 tCO2e', () => {
    expect(calculateFreightEmissions(STATE).toFixed()).toBe('71.675')
  })

  it('ajoute le ferroviaire et le fluvial : 71 675 + 644,2462 + 1 031,415 kgCO2e, soit 73,3506612 tCO2e', () => {
    const withOtherModes = {
      ...STATE,
      railTonneKilometres: quantity<'TonneKilometres'>('100000'),
      waterwayTonneKilometres: quantity<'TonneKilometres'>('50000'),
    }
    expect(calculateFreightEmissions(withOtherModes).toFixed()).toBe('73.3506612')
  })

  it('renvoie zéro sans aucun t.km', () => {
    const empty = { ...STATE, roadTonneKilometres: quantity<'TonneKilometres'>('0') }
    expect(calculateFreightEmissions(empty).toFixed()).toBe('0')
  })
})

describe('calculateFreightEmissionsReduction', () => {
  it('est l’écart des émissions avant et après : 71,675 − 35,8375 = 35,8375 tCO2e', () => {
    const after = { ...STATE, roadTonneKilometres: quantity<'TonneKilometres'>('500000') }
    expect(calculateFreightEmissionsReduction({ before: STATE, after }).toFixed()).toBe('35.8375')
  })

  it('est négative quand les émissions augmentent', () => {
    const after = { ...STATE, roadTonneKilometres: quantity<'TonneKilometres'>('1100000') }
    expect(calculateFreightEmissionsReduction({ before: STATE, after }).isNegative()).toBe(true)
  })
})

describe('scaleFreightTransport', () => {
  const withOtherModes: FreightState = {
    ...STATE,
    railTonneKilometres: quantity<'TonneKilometres'>('100000'),
    waterwayTonneKilometres: quantity<'TonneKilometres'>('50000'),
  }

  it('multiplie les t.km des trois modes : ×1,05 donne 1 050 000, 105 000 et 52 500 t.km', () => {
    const scaled = scaleFreightTransport({ state: withOtherModes, factor: toBig('1.05') })
    expect([
      scaled.roadTonneKilometres.toFixed(),
      scaled.railTonneKilometres.toFixed(),
      scaled.waterwayTonneKilometres.toFixed(),
    ]).toEqual(['1050000', '105000', '52500'])
  })

  it('garde les facteurs d’émission et la part du parc', () => {
    const scaled = scaleFreightTransport({ state: withOtherModes, factor: toBig('0.9') })
    expect({
      ...scaled,
      roadTonneKilometres: withOtherModes.roadTonneKilometres,
      railTonneKilometres: withOtherModes.railTonneKilometres,
      waterwayTonneKilometres: withOtherModes.waterwayTonneKilometres,
    }).toEqual(withOtherModes)
  })

  it('multiplie les émissions par le même facteur : 71,675 tCO2e deviennent 75,25875 à ×1,05', () => {
    const scaled = scaleFreightTransport({ state: STATE, factor: toBig('1.05') })
    expect(calculateFreightEmissions(scaled).toFixed()).toBe('75.25875')
  })

  it('ne change pas l’état reçu', () => {
    scaleFreightTransport({ state: STATE, factor: toBig('2') })
    expect(STATE.roadTonneKilometres.toFixed()).toBe('1000000')
  })
})

describe('scaleFreightEmissionFactors', () => {
  const ratios = { thermal: toBig('0.9'), electric: toBig('0.8') }

  it('multiplie le facteur thermique par 0,9 et l’électrique par 0,8 : 0,08 devient 0,072 et 0,0467 devient 0,03736', () => {
    const scaled = scaleFreightEmissionFactors({ state: STATE, ratios })
    expect([scaled.thermalEmissionFactor.toFixed(), scaled.electricEmissionFactor.toFixed()]).toEqual([
      '0.072',
      '0.03736',
    ])
  })

  it('donne 63,34 tCO2e au lieu de 71,675 : 0,75 × 0,072 + 0,25 × 0,03736 = 0,06334 kgCO2e par t.km', () => {
    const scaled = scaleFreightEmissionFactors({ state: STATE, ratios })
    expect(calculateFreightEmissions(scaled).toFixed()).toBe('63.34')
  })

  it('garde les t.km, la part du parc et les facteurs des autres modes', () => {
    const scaled = scaleFreightEmissionFactors({ state: STATE, ratios })
    expect({ ...scaled, thermalEmissionFactor: STATE.thermalEmissionFactor, electricEmissionFactor: STATE.electricEmissionFactor }).toEqual(STATE)
  })
})

