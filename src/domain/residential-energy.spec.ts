import { describe, expect, it } from 'vitest'
import {
  calculateResidentialEmissions,
  calculateResidentialEmissionsReduction,
  createResidentialState,
  toResidentialConsumption,
  withConsumption,
} from './residential-energy.ts'
import { quantity } from './units.ts'

const CONSUMPTION = {
  electricity: quantity<'MegawattHours'>('1000'),
  naturalGas: quantity<'MegawattHours'>('2000'),
  fuelOil: quantity<'MegawattHours'>('500'),
  liquefiedPetroleumGas: quantity<'MegawattHours'>('100'),
  heat: quantity<'MegawattHours'>('300'),
}

const STATE = createResidentialState({
  consumption: CONSUMPTION,
  heatEmissionFactor: quantity<'KgCo2ePerKwh'>('0.1'),
})

describe('createResidentialState', () => {
  it('ajoute le bois, à 0 MWh et à un facteur nul : le bois est absent des données et ses émissions comptées au prélèvement', () => {
    expect([STATE.consumption.wood.toFixed(), STATE.emissionFactors.wood.toFixed()]).toEqual(['0', '0'])
  })

  it('reprend le facteur du réseau de chaleur du territoire', () => {
    expect(STATE.emissionFactors.heat.toFixed()).toBe('0.1')
  })

  it('reprend les consommations', () => {
    expect(toResidentialConsumption(STATE)).toEqual(CONSUMPTION)
  })
})

describe('calculateResidentialEmissions', () => {
  it('somme consommation × facteur de chaque vecteur : le bois, à zéro, ne compte pas', () => {
    const woodState = withConsumption({
      state: STATE,
      consumption: { ...STATE.consumption, wood: quantity<'MegawattHours'>('1000000') },
    })
    expect(calculateResidentialEmissions(woodState).toFixed()).toBe(calculateResidentialEmissions(STATE).toFixed())
  })

  it('compte la chaleur à son facteur : 300 MWh × 0,1 = 30 tCO2e, soit 30 de plus que sans chaleur', () => {
    const withoutHeat = withConsumption({
      state: STATE,
      consumption: { ...STATE.consumption, heat: quantity<'MegawattHours'>('0') },
    })
    const gap = calculateResidentialEmissions(STATE).minus(calculateResidentialEmissions(withoutHeat))
    expect(gap.toFixed()).toBe('30')
  })
})

describe('calculateResidentialEmissionsReduction', () => {
  it('donne la différence des émissions : retirer 300 MWh de chaleur à 0,1 évite 30 tCO2e', () => {
    const after = withConsumption({
      state: STATE,
      consumption: { ...STATE.consumption, heat: quantity<'MegawattHours'>('0') },
    })
    expect(calculateResidentialEmissionsReduction({ before: STATE, after }).toFixed()).toBe('30')
  })

  it('est nulle entre deux états identiques', () => {
    expect(calculateResidentialEmissionsReduction({ before: STATE, after: STATE }).toFixed()).toBe('0')
  })
})
