import { describe, expect, it } from 'vitest'
import { toBig } from './domain/big-number.ts'
import { createDefaultCombiner } from './create-default-combiner.ts'

const combine = createDefaultCombiner()

const HAIES = { kilometresHaiesCreesParAn: '10' }

function utcatf(inventaireADate?: object) {
  return combine({
    id: 'scenario_utcatf',
    territory: { level: 'region', code: '84' },
    parameters: { haies: HAIES, ...(inventaireADate === undefined ? {} : { inventaireADate }) },
  })
}

describe('createDefaultCombiner, inventaire à date de l’UTCATF', () => {
  it('reprend un solde saisi négatif, un territoire qui stocke, et retranche les réductions', () => {
    const result = utcatf({ source: 'saisie', emissions: '-500000' })._unsafeUnwrap()
    expect(result.inventoryAtDate).toEqual({
      source: 'saisie',
      emissions: '-500000',
      emissionsAfterLevers: toBig('-500000').minus(result.reduction).toFixed(),
    })
  })

  it('reprend un solde saisi positif, un territoire qui déstocke', () => {
    expect(utcatf({ source: 'saisie', emissions: '20000' })._unsafeUnwrap().inventoryAtDate?.emissions).toBe('20000')
  })

  it.each(['citepa', 'observatoires'])('refuse la source %s, qui ne publie pas l’UTCATF', (source) => {
    expect(utcatf({ source })._unsafeUnwrapErr()).toMatchObject({ kind: 'invalid_request' })
  })

  it('annonce l’inventaire saisi, le calcul par différence et le signe parmi les hypothèses', () => {
    const assumption = utcatf({ source: 'saisie', emissions: '-500000' })._unsafeUnwrap().appliedAssumptions[
      'inventoryAtDate'
    ]
    expect(assumption?.value).toBe('-500000')
    expect(assumption?.source).toContain('emissionsAfterLevers')
    expect(assumption?.limit).toContain('négatif quand le territoire stocke')
  })

  it('ne renvoie pas d’inventaire sans saisie', () => {
    expect(utcatf()._unsafeUnwrap()).not.toHaveProperty('inventoryAtDate')
  })
})
