import { describe, expect, it } from 'vitest'
import { createDefaultCombiner } from './create-default-combiner.ts'

const combine = createDefaultCombiner()

const REGION_84 = { level: 'region', code: '84' }

const GRENOBLE = { level: 'epci', code: '200040715' }

const PASSENGER_PARAMETERS = { fractionFerroviaireTransportsCollectifs: '0' }

function inventoryLimitOf({
  id,
  territory = REGION_84,
  inventaireADate,
  parameters = {},
}: {
  id: string
  territory?: object
  inventaireADate: object
  parameters?: object
}): string | undefined {
  return combine({ id, territory, parameters: { ...parameters, inventaireADate } })._unsafeUnwrap().appliedAssumptions[
    'inventoryAtDate'
  ]?.limit
}

describe('createDefaultCombiner, écarts de périmètre annoncés entre l’inventaire et la part des leviers', () => {
  it.each([{ source: 'citepa' }, { source: 'saisie', emissions: '1000000' }])(
    'annonce pour les déchets l’incinération avec récupération d’énergie, que l’inventaire peut ranger dans l’énergie ($source)',
    (inventaireADate) => {
      expect(inventoryLimitOf({ id: 'scenario_dechets', inventaireADate })).toContain('incinération avec récupération d’énergie')
    },
  )

  it('l’annonce aussi avec le bouquet des observatoires', () => {
    expect(
      inventoryLimitOf({ id: 'scenario_dechets', territory: GRENOBLE, inventaireADate: { source: 'observatoires' } }),
    ).toContain('incinération avec récupération d’énergie')
  })

  it.each([
    { id: 'scenario_personnes', parameters: PASSENGER_PARAMETERS },
    { id: 'scenario_marchandises', parameters: {} },
  ])('annonce pour $id l’électricité des véhicules, absente du secteur Transports du CITEPA', ({ id, parameters }) => {
    expect(inventoryLimitOf({ id, parameters, inventaireADate: { source: 'citepa' } })).toContain('véhicules électriques')
  })

  it('ne l’annonce pas avec le bouquet des observatoires, qui compte l’électricité consommée', () => {
    expect(
      inventoryLimitOf({
        id: 'scenario_personnes',
        territory: GRENOBLE,
        parameters: PASSENGER_PARAMETERS,
        inventaireADate: { source: 'observatoires' },
      }),
    ).not.toContain('véhicules électriques')
  })

  it('ne l’annonce pas pour un inventaire saisi, dont le périmètre est celui de la collectivité', () => {
    expect(
      inventoryLimitOf({
        id: 'scenario_personnes',
        parameters: PASSENGER_PARAMETERS,
        inventaireADate: { source: 'saisie', emissions: '1000000' },
      }),
    ).not.toContain('véhicules électriques')
  })
})
