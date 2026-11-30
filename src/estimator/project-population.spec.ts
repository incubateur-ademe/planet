import type BigNumber from 'bignumber.js'
import { describe, expect, it } from 'vitest'
import { toBig } from '../domain/big-number.ts'
import { quantity } from '../domain/units.ts'
import { projectPopulation } from './project-population.ts'

const scale = ({ state, factor }: { state: BigNumber; factor: BigNumber }): BigNumber => state.times(factor)
const emissionsOf = (state: BigNumber): BigNumber => state
const reductionOf = ({ before, after }: { before: BigNumber; after: BigNumber }): BigNumber => before.minus(after)

function projection(evolution: string, final = '478.35') {
  return projectPopulation({
    initial: toBig('599'),
    final: toBig(final),
    evolution: quantity<'RelativeChange'>(evolution),
    scale,
    calculateEmissions: emissionsOf,
    calculateReduction: reductionOf,
  })
}

describe('projectPopulation', () => {
  it('applique 1 + évolution à l’état final : +5 % donnent un facteur de 1,05 et 502,27 tCO2e projetées', () => {
    expect(projection('0.05')).toEqual({
      populationFactor: '1.05',
      projectedEmissions: '502.27',
      netReduction: '96.73',
    })
  })

  it('projette une baisse : −10 % donnent un facteur de 0,9', () => {
    expect(projection('-0.1')).toEqual({
      populationFactor: '0.9',
      projectedEmissions: '430.52',
      netReduction: '168.49',
    })
  })

  it('renvoie un facteur de 1 sans évolution : les émissions projetées sont celles de l’état final', () => {
    expect(projection('0')).toEqual({
      populationFactor: '1',
      projectedEmissions: '478.35',
      netReduction: '120.65',
    })
  })

  it('garde le facteur exact, sans l’arrondir à deux décimales', () => {
    expect(projection('0.0123').populationFactor).toBe('1.0123')
  })

  it('donne une réduction nette négative quand les émissions projetées dépassent le départ', () => {
    expect(projection('0.5', '599').netReduction).toBe('-299.5')
  })
})
