import { describe, expect, it } from 'vitest'
import { toBig } from './domain/big-number.ts'
import { createDefaultCombiner } from './create-default-combiner.ts'

const combine = createDefaultCombiner()

const REGION_84 = { level: 'region', code: '84' }

const CITEPA_84 = {
  transports: '16668253.060899751',
  residentiel: '6446538.541731932',
  dechets: '2508422.5406613452',
}

const PASSENGER_NATIONAL = ['29.996601218863', '36.424312355702', '2.977245388563', '1.379386785112']

const TRANSPORT_NATIONAL = '121.969562420662'

const DEFAULT_PASSENGER_SHARE = PASSENGER_NATIONAL.reduce((total, value) => total.plus(value), toBig('0')).dividedBy(
  TRANSPORT_NATIONAL,
)

function inventoryOf({
  id,
  territory = REGION_84,
  inventaireADate = { source: 'citepa' },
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

describe('createDefaultCombiner, inventaire à date lu dans l’inventaire territorialisé du CITEPA (2021)', () => {
  it.each([
    ['scenario_residentiel', CITEPA_84.residentiel],
    ['scenario_dechets', CITEPA_84.dechets],
  ])('reprend pour %s la valeur du secteur en région 84', (id, expected) => {
    const { inventoryAtDate } = inventoryOf({ id })._unsafeUnwrap()
    expectWithinACent(inventoryAtDate?.emissions, toBig(expected))
    expect([inventoryAtDate?.source, inventoryAtDate?.year]).toEqual(['citepa', '2021'])
  })

  it('attribue aux personnes la part nationale de la SNBC3 en 2023 du transport, 58,03 %', () => {
    const { inventoryAtDate } = inventoryOf({
      id: 'scenario_personnes',
      parameters: { fractionFerroviaireTransportsCollectifs: '0' },
    })._unsafeUnwrap()
    expectWithinACent(inventoryAtDate?.emissions, toBig(CITEPA_84.transports).times(DEFAULT_PASSENGER_SHARE))
  })

  it('attribue aux marchandises le reste du transport, 41,97 %', () => {
    const { inventoryAtDate } = inventoryOf({ id: 'scenario_marchandises' })._unsafeUnwrap()
    const freightShare = toBig('1').minus(DEFAULT_PASSENGER_SHARE)
    expectWithinACent(inventoryAtDate?.emissions, toBig(CITEPA_84.transports).times(freightShare))
  })

  it.each([
    ['scenario_personnes', '0.7'],
    ['scenario_marchandises', '0.3'],
  ])('applique la part des personnes saisie pour %s : 70 % aux personnes, 30 % aux marchandises', (id, share) => {
    const { inventoryAtDate } = inventoryOf({
      id,
      inventaireADate: { source: 'citepa', partTransportPersonnes: '0.7' },
      parameters: id === 'scenario_personnes' ? { fractionFerroviaireTransportsCollectifs: '0' } : {},
    })._unsafeUnwrap()
    expectWithinACent(inventoryAtDate?.emissions, toBig(CITEPA_84.transports).times(share))
  })

  it.each(['scenario_residentiel', 'scenario_dechets'])('refuse une part des personnes pour %s', (id) => {
    const error = inventoryOf({ id, inventaireADate: { source: 'citepa', partTransportPersonnes: '0.5' } })._unsafeUnwrapErr()
    expect(error).toMatchObject({ kind: 'invalid_request' })
  })

  it('refuse une part des personnes avec une valeur saisie', () => {
    const error = inventoryOf({
      id: 'scenario_personnes',
      inventaireADate: { source: 'saisie', emissions: '1000', partTransportPersonnes: '0.5' },
    })._unsafeUnwrapErr()
    expect(error).toMatchObject({ kind: 'invalid_request' })
  })

  it('lit le département : Ain en 2021', () => {
    const { inventoryAtDate } = inventoryOf({
      id: 'scenario_residentiel',
      territory: { level: 'departement', code: '01' },
    })._unsafeUnwrap()
    expect(toBig(inventoryAtDate?.emissions ?? '0').isGreaterThan(0)).toBe(true)
  })

  it('signale un EPCI absent de l’inventaire de 2021, sans valeur inventée', () => {
    const error = inventoryOf({ id: 'scenario_residentiel', territory: { level: 'epci', code: '245701222' } })._unsafeUnwrapErr()
    expect(error).toMatchObject({ kind: 'missing_data' })
  })

  it('annonce la source, l’année et la répartition du transport parmi les hypothèses', () => {
    const assumption = inventoryOf({ id: 'scenario_marchandises' })._unsafeUnwrap().appliedAssumptions['inventoryAtDate']
    expect(assumption?.source).toContain('CITEPA')
    expect(assumption?.source).toContain('2021')
    expect(assumption?.source).toContain('58,03 %')
    expect(assumption?.limit).toContain('ferroviaire')
  })

  it('n’annonce pas de répartition du transport pour le résidentiel', () => {
    const assumption = inventoryOf({ id: 'scenario_residentiel' })._unsafeUnwrap().appliedAssumptions['inventoryAtDate']
    expect(assumption?.source).not.toContain('58,03 %')
  })

  it('annonce la part des personnes saisie', () => {
    const assumption = inventoryOf({
      id: 'scenario_marchandises',
      inventaireADate: { source: 'citepa', partTransportPersonnes: '0.7' },
    })._unsafeUnwrap().appliedAssumptions['inventoryAtDate']
    expect(assumption?.source).toContain('part des personnes saisie, 0.7')
  })

  it('renvoie la source saisie, sans année, pour une valeur saisie', () => {
    const { inventoryAtDate } = inventoryOf({
      id: 'scenario_dechets',
      inventaireADate: { source: 'saisie', emissions: '1000' },
    })._unsafeUnwrap()
    expect(inventoryAtDate?.source).toBe('saisie')
    expect(inventoryAtDate).not.toHaveProperty('year')
  })
})
