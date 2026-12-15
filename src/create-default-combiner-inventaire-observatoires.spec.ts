import { describe, expect, it } from 'vitest'
import { toBig } from './domain/big-number.ts'
import { createDefaultCombiner } from './create-default-combiner.ts'

const combine = createDefaultCombiner()

const GRENOBLE = { level: 'epci', code: '200040715' }

const PASSENGER_NATIONAL = ['29.996601218863', '36.424312355702', '2.977245388563', '1.379386785112']

const DEFAULT_PASSENGER_SHARE = PASSENGER_NATIONAL.reduce((total, value) => total.plus(value), toBig('0')).dividedBy(
  '121.969562420662',
)

function inventoryOf({
  id,
  territory = GRENOBLE,
  inventaireADate = { source: 'observatoires' },
  parameters = {},
}: {
  id: string
  territory?: object
  inventaireADate?: object
  parameters?: object
}) {
  return combine({ id, territory, parameters: { ...parameters, inventaireADate } })
}

function expectWithinACent(actual: string | undefined, expected: ReturnType<typeof toBig>) {
  expect(toBig(actual ?? '').minus(expected).abs().isLessThanOrEqualTo('0.01'), `${actual ?? ''} ≠ ${expected.toFixed()}`).toBe(true)
}

describe('createDefaultCombiner, inventaire à date lu dans le bouquet des observatoires régionaux, CITEPA en secours', () => {
  it.each([
    ['scenario_residentiel', '297014.9683'],
    ['scenario_dechets', '43136.85767'],
  ])('reprend pour %s la dernière année publiée par l’ORCAE pour Grenoble-Alpes Métropole', (id, expected) => {
    const { inventoryAtDate } = inventoryOf({ id })._unsafeUnwrap()
    expectWithinACent(inventoryAtDate?.emissions, toBig(expected))
    expect([inventoryAtDate?.source, inventoryAtDate?.year]).toEqual(['observatoires', '2024'])
    expect(inventoryAtDate).not.toHaveProperty('fallback')
  })

  it('attribue aux personnes la part nationale du transport publié par l’observatoire', () => {
    const { inventoryAtDate } = inventoryOf({
      id: 'scenario_personnes',
      parameters: { fractionFerroviaireTransportsCollectifs: '0' },
    })._unsafeUnwrap()
    expectWithinACent(inventoryAtDate?.emissions, toBig('494726.186979').times(DEFAULT_PASSENGER_SHARE))
  })

  it('applique la part des personnes saisie au transport publié par l’observatoire', () => {
    const { inventoryAtDate } = inventoryOf({
      id: 'scenario_personnes',
      inventaireADate: { source: 'observatoires', partTransportPersonnes: '0.5' },
      parameters: { fractionFerroviaireTransportsCollectifs: '0' },
    })._unsafeUnwrap()
    expectWithinACent(inventoryAtDate?.emissions, toBig('494726.186979').times('0.5'))
  })

  it('bascule sur le CITEPA quand l’observatoire ne publie pas le secteur pour l’EPCI, et l’annonce', () => {
    const territory = { level: 'epci', code: '200000545' }
    const fromObservatories = inventoryOf({ id: 'scenario_dechets', territory })._unsafeUnwrap()
    const fromCitepa = inventoryOf({ id: 'scenario_dechets', territory, inventaireADate: { source: 'citepa' } })._unsafeUnwrap()
    expect(fromObservatories.inventoryAtDate).toEqual({ ...fromCitepa.inventoryAtDate, fallback: true })
    expect(fromObservatories.appliedAssumptions['inventoryAtDate']?.source).toContain('n’en publie pas')
  })

  it('bascule sur le CITEPA pour le transport, avec la même part des personnes', () => {
    const territory = { level: 'epci', code: '200005957' }
    const parameters = { fractionFerroviaireTransportsCollectifs: '0' }
    const fromObservatories = inventoryOf({ id: 'scenario_personnes', territory, parameters })._unsafeUnwrap()
    const fromCitepa = inventoryOf({
      id: 'scenario_personnes',
      territory,
      parameters,
      inventaireADate: { source: 'citepa' },
    })._unsafeUnwrap()
    expect(fromObservatories.inventoryAtDate?.emissions).toBe(fromCitepa.inventoryAtDate?.emissions)
    expect(fromObservatories.inventoryAtDate?.fallback).toBe(true)
  })

  it('signale un EPCI absent des deux inventaires, sans valeur inventée', () => {
    const error = inventoryOf({ id: 'scenario_residentiel', territory: { level: 'epci', code: '245701222' } })._unsafeUnwrapErr()
    expect(error).toMatchObject({ kind: 'missing_data' })
  })

  it('annonce l’observatoire, l’année et le statut parmi les hypothèses', () => {
    const assumption = inventoryOf({ id: 'scenario_residentiel' })._unsafeUnwrap().appliedAssumptions['inventoryAtDate']
    expect(assumption?.source).toContain('ORCAE')
    expect(assumption?.source).toContain('2024')
    expect(assumption?.source).toContain('provisoire')
    expect(assumption?.limit).toContain('observatoire')
  })

  it.each([
    ['scenario_residentiel', { level: 'departement', code: '38' }],
    ['scenario_dechets', { level: 'region', code: '84' }],
    ['scenario_personnes', { level: 'departement', code: '38' }],
    ['scenario_marchandises', { level: 'region', code: '84' }],
  ])('refuse le bouquet des observatoires pour %s hors EPCI, avec un exemple', (id, territory) => {
    const error = inventoryOf({ id, territory })._unsafeUnwrapErr()
    const issue = error.kind === 'invalid_request' ? error.issues.find(({ code }) => code === 'invalid_combination') : undefined
    expect(issue).toMatchObject({ parameter: 'parameters.inventaireADate.source' })
    expect(issue?.message).toContain('par exemple')
  })
})
