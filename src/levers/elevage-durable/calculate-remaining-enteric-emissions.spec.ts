import { describe, expect, it } from 'vitest'
import { quantity } from '../../domain/units.ts'
import type { AnimalChange } from './calculate-elevage-durable-reduction.ts'
import { calculateRemainingEntericEmissions } from './calculate-remaining-enteric-emissions.ts'
import type { LivestockHeadcount } from './data/read-livestock-headcount.ts'

const NO_HEADS = quantity<'Heads'>('0')

const HEADCOUNT: LivestockHeadcount = {
  dairyCows: quantity<'Heads'>('1000'),
  otherCattle: quantity<'Heads'>('100'),
  sows: NO_HEADS,
  otherPigs: NO_HEADS,
  goats: NO_HEADS,
  sheep: NO_HEADS,
  horses: NO_HEADS,
  mulesAndDonkeys: NO_HEADS,
  layingHens: NO_HEADS,
  broilers: NO_HEADS,
  otherPoultry: NO_HEADS,
}

const DAIRY_CHANGE: AnimalChange = {
  animalType: 'dairyCows',
  headcount: HEADCOUNT.dairyCows,
  headcountReduction: quantity<'Fraction'>('0.1'),
  entericEmissionReduction: quantity<'Fraction'>('0.5'),
  targetShares: {
    liquid: quantity<'Fraction'>('0.5'),
    solid: quantity<'Fraction'>('0.3'),
    pasture: quantity<'Fraction'>('0.2'),
    anaerobicDigestion: quantity<'Fraction'>('0'),
  },
}

describe('calculateRemainingEntericEmissions', () => {
  it('sans changement : 1 000 vaches à 121 kg et 100 autres bovins à 51 kg de CH4, PRG 28, font 3 388 + 142,8 = 3 530,8 tCO2e', () => {
    expect(calculateRemainingEntericEmissions({ headcount: HEADCOUNT, changes: [] }).toFixed()).toBe('3530.8')
  })

  it('avec −10 % d’effectif et −50 % d’émissions entériques des vaches : 1 524,6 + 142,8 = 1 667,4 tCO2e', () => {
    expect(calculateRemainingEntericEmissions({ headcount: HEADCOUNT, changes: [DAIRY_CHANGE] }).toFixed()).toBe('1667.4')
  })
})
