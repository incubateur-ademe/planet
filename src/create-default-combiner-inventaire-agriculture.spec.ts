import { describe, expect, it } from 'vitest'
import { toBig } from './domain/big-number.ts'
import { createDefaultCombiner } from './create-default-combiner.ts'
import { toOutput } from './estimator/chain-stages.ts'

const combine = createDefaultCombiner()

const REGION_84 = { level: 'region', code: '84' }

const FERTILISATION = { fractionReductionAzote: '0.1' }

function agriculture({ territory = REGION_84, inventaireADate }: { territory?: object; inventaireADate?: object }) {
  return combine({
    id: 'scenario_agriculture',
    territory,
    parameters: { fertilisationAzotee: FERTILISATION, ...(inventaireADate === undefined ? {} : { inventaireADate }) },
  })
}

describe('createDefaultCombiner, inventaire à date de l’agriculture', () => {
  it('lit le secteur Agriculture du CITEPA en 2021 et renvoie l’inventaire moins les réductions, région 84', () => {
    const result = agriculture({ inventaireADate: { source: 'citepa' } })._unsafeUnwrap()
    expect(result.inventoryAtDate).toEqual({
      source: 'citepa',
      year: '2021',
      emissions: '7890637.74',
      emissionsAfterLevers: toOutput(toBig('7890637.738679277').minus(result.reduction)),
    })
  })

  it('reprend un inventaire saisi', () => {
    const result = agriculture({ inventaireADate: { source: 'saisie', emissions: '8000000' } })._unsafeUnwrap()
    expect(result.inventoryAtDate).toEqual({
      source: 'saisie',
      emissions: '8000000',
      emissionsAfterLevers: toBig('8000000').minus(result.reduction).toFixed(),
    })
  })

  it('ne partage pas l’inventaire entre la part des leviers et le hors périmètre, faute d’émissions de départ', () => {
    const result = agriculture({ inventaireADate: { source: 'citepa' } })._unsafeUnwrap()
    expect(result).not.toHaveProperty('leverScopeEmissions')
    expect(result.inventoryAtDate).not.toHaveProperty('outOfScopeEmissions')
  })

  it('annonce l’inventaire, sa source et ses limites parmi les hypothèses', () => {
    const assumption = agriculture({ inventaireADate: { source: 'citepa' } })._unsafeUnwrap().appliedAssumptions[
      'inventoryAtDate'
    ]
    expect(assumption?.value).toBe('7890637.74')
    expect(assumption?.source).toContain('emissionsAfterLevers')
    expect(assumption?.limit).toContain('secteur Agriculture')
  })

  it('refuse le bouquet des observatoires, dont l’indicateur de l’agriculture n’est pas extrait', () => {
    const error = agriculture({ territory: { level: 'epci', code: '200040715' }, inventaireADate: { source: 'observatoires' } })._unsafeUnwrapErr()
    expect(error).toMatchObject({ kind: 'invalid_request' })
  })

  it('ne renvoie pas d’inventaire sans saisie', () => {
    expect(agriculture({})._unsafeUnwrap()).not.toHaveProperty('inventoryAtDate')
  })
})
