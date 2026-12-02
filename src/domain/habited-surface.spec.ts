import { describe, expect, it } from 'vitest'
import { calculateHabitedSurfaceFactor } from './habited-surface.ts'
import { quantity } from './units.ts'

function factorOf({
  populationEvolution,
  residentDensification,
  newcomerDensification,
}: {
  populationEvolution: string
  residentDensification: string
  newcomerDensification: string
}): string {
  return calculateHabitedSurfaceFactor({
    populationEvolution: quantity<'RelativeChange'>(populationEvolution),
    residentDensification: quantity<'RelativeChange'>(residentDensification),
    newcomerDensification: quantity<'RelativeChange'>(newcomerDensification),
  })
    .decimalPlaces(6)
    .toFixed()
}

describe('calculateHabitedSurfaceFactor', () => {
  it('population en hausse : résidents à 1 ÷ (1 + 10 %), nouveaux habitants à 5 % ÷ (1 + 20 %), soit 0,950758', () => {
    expect(
      factorOf({ populationEvolution: '0.05', residentDensification: '0.1', newcomerDensification: '0.2' }),
    ).toBe('0.950758')
  })

  it('population en baisse : (1 − 10 %) ÷ (1 + 10 %) = 0,818182, sans les nouveaux habitants', () => {
    expect(
      factorOf({ populationEvolution: '-0.1', residentDensification: '0.1', newcomerDensification: '0.5' }),
    ).toBe('0.818182')
  })

  it('sans densification, suit la population : 1,05', () => {
    expect(factorOf({ populationEvolution: '0.05', residentDensification: '0', newcomerDensification: '0' })).toBe(
      '1.05',
    )
  })

  it('une densification négative (décohabitation) augmente la surface : 1 ÷ (1 − 20 %) = 1,25', () => {
    expect(factorOf({ populationEvolution: '0', residentDensification: '-0.2', newcomerDensification: '0' })).toBe(
      '1.25',
    )
  })
})
