import { describe, expect, it } from 'vitest'
import { toBig } from './domain/big-number.ts'
import { createDefaultCombiner } from './create-default-combiner.ts'

const combine = createDefaultCombiner()

const NEUTRAL_SOBRIETY = { fractionMenagesSobres: '0', fractionReductionConsommation: '0' }

function residential({
  territory,
  inventaireADate,
  projection,
}: {
  territory: object
  inventaireADate: object
  projection?: object
}) {
  return combine({
    id: 'scenario_residentiel',
    territory,
    parameters: { sobriete: NEUTRAL_SOBRIETY, inventaireADate, ...(projection === undefined ? {} : { projection }) },
  })._unsafeUnwrap()
}

function expectWithinACent(actual: string | undefined, expected: ReturnType<typeof toBig>) {
  expect(toBig(actual ?? '').minus(expected).abs().isLessThanOrEqualTo('0.01'), `${actual ?? ''} ≠ ${expected.toFixed()}`).toBe(true)
}

describe('createDefaultCombiner, inventaire résidentiel du CITEPA comparé à périmètre égal', () => {
  it('retire de la part comparée l’électricité et les réseaux de chaleur, absents du secteur Résidentiel du CITEPA, région 84', () => {
    const result = residential({ territory: { level: 'region', code: '84' }, inventaireADate: { source: 'citepa' } })
    expect(result.leverScopeEmissions).toBe('4686750.91')
    expect(result.inventoryAtDate).toEqual({
      source: 'citepa',
      year: '2021',
      emissions: '6446538.54',
      notInInventoryEmissions: '779836.85',
      outOfScopeEmissions: '2539624.48',
    })
  })

  it('fait de même quand le bouquet des observatoires se replie sur le CITEPA, EPCI 245400262', () => {
    const result = residential({ territory: { level: 'epci', code: '245400262' }, inventaireADate: { source: 'observatoires' } })
    const inventory = result.inventoryAtDate
    expect([inventory?.source, inventory?.fallback, inventory?.notInInventoryEmissions]).toEqual(['citepa', true, '4344.92'])
    expectWithinACent(
      inventory?.outOfScopeEmissions,
      toBig(inventory?.emissions ?? '').minus(result.leverScopeEmissions ?? '').plus('4344.92'),
    )
  })

  it('garde toute la part des leviers avec le bouquet des observatoires, qui compte l’électricité et la chaleur consommées, EPCI 200040715', () => {
    const inventory = residential({ territory: { level: 'epci', code: '200040715' }, inventaireADate: { source: 'observatoires' } }).inventoryAtDate
    expect(inventory).not.toHaveProperty('notInInventoryEmissions')
    expect(inventory?.outOfScopeEmissions).toBe('117428.47')
  })

  it('garde toute la part des leviers avec un inventaire saisi', () => {
    const result = residential({ territory: { level: 'region', code: '84' }, inventaireADate: { source: 'saisie', emissions: '6000000' } })
    expect(result.inventoryAtDate).not.toHaveProperty('notInInventoryEmissions')
    expect(result.inventoryAtDate?.outOfScopeEmissions).toBe('1313249.09')
  })

  it('projette le hors périmètre comparé à périmètre égal, région 84', () => {
    const result = residential({
      territory: { level: 'region', code: '84' },
      inventaireADate: { source: 'citepa' },
      projection: { evolutionPopulation: '0.04', anneeHorizon: 2030 },
    })
    expect(result.projection?.projectedOutOfScopeEmissions).toBe('2641209.46')
  })

  it('annonce le périmètre comparé dans l’hypothèse de l’inventaire', () => {
    const assumption = residential({ territory: { level: 'region', code: '84' }, inventaireADate: { source: 'citepa' } })
      .appliedAssumptions['inventoryAtDate']
    expect(assumption?.source).toContain('notInInventoryEmissions')
  })
})
