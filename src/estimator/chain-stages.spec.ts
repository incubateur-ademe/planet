import type BigNumber from 'bignumber.js'
import { describe, expect, it } from 'vitest'
import { toBig } from '../domain/big-number.ts'
import { chainStages, toOutput } from './chain-stages.ts'

const emissionsOf = ({ before, after }: { before: BigNumber; after: BigNumber }): BigNumber => before.minus(after)

function halve(lever: 'dechets_sobriete' | 'dechets_mode_de_traitement') {
  return { lever, apply: (state: BigNumber) => state.times(toBig('0.5')) } as const
}

describe('chainStages', () => {
  it('applique chaque étape sur l’état laissé par la précédente : 100 puis 50 puis 25', () => {
    const chain = chainStages({
      initial: toBig('100'),
      stages: [halve('dechets_mode_de_traitement'), halve('dechets_sobriete')],
      calculateReduction: emissionsOf,
    })
    expect(chain.final.toFixed()).toBe('25')
  })

  it('donne la contribution de chaque étape et le cumul : 50 et 50, puis 25 et 75', () => {
    const chain = chainStages({
      initial: toBig('100'),
      stages: [halve('dechets_mode_de_traitement'), halve('dechets_sobriete')],
      calculateReduction: emissionsOf,
    })
    expect(chain.steps).toEqual([
      { lever: 'dechets_mode_de_traitement', reduction: '50', cumulativeReduction: '50' },
      { lever: 'dechets_sobriete', reduction: '25', cumulativeReduction: '75' },
    ])
  })

  it('arrondit chaque valeur à deux décimales, demi supérieur', () => {
    const chain = chainStages({
      initial: toBig('1'),
      stages: [{ lever: 'dechets_sobriete', apply: () => toBig('0.4325') }],
      calculateReduction: emissionsOf,
    })
    expect(chain.steps).toEqual([{ lever: 'dechets_sobriete', reduction: '0.57', cumulativeReduction: '0.57' }])
  })

  it('renvoie l’état de départ et aucune étape sans aucune étape', () => {
    const chain = chainStages({ initial: toBig('100'), stages: [], calculateReduction: emissionsOf })
    expect([chain.final.toFixed(), chain.steps]).toEqual(['100', []])
  })
})

describe('toOutput', () => {
  it.each([
    ['2.675', '2.68'],
    ['2.674', '2.67'],
    ['-2.675', '-2.68'],
    ['3.10', '3.1'],
    ['0', '0'],
  ])('arrondit %s à deux décimales : %s', (value, expected) => {
    expect(toOutput(toBig(value))).toBe(expected)
  })
})
