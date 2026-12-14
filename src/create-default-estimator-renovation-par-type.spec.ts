import { describe, expect, it } from 'vitest'
import { toBig } from './domain/big-number.ts'
import { createDefaultCombiner } from './create-default-combiner.ts'
import { createDefaultEstimator } from './create-default-estimator.ts'

const estimate = createDefaultEstimator()
const combine = createDefaultCombiner()

const TERRITORY = { level: 'region', code: '84' }

function reductionOf(parameters: object): string {
  return estimate({ id: 'residentiel_renovation', territory: TERRITORY, parameters })._unsafeUnwrap().reduction
}

function issueOf(parameters: object) {
  const error = estimate({ id: 'residentiel_renovation', territory: TERRITORY, parameters })._unsafeUnwrapErr()
  return error.kind === 'invalid_request' ? error.issues[0] : undefined
}

describe('residentiel_renovation, pourcentage de parc rénové par type de logement (documentation, 7.2.2.2)', () => {
  it('donne le même résultat que le pourcentage unique quand les trois types ont le même pourcentage', () => {
    const byType = reductionOf({ fractionParcRenoveParType: { individuel: '0.2', collectifPrive: '0.2', collectifSocial: '0.2' } })
    expect(byType).toBe(reductionOf({ fractionParcRenove: '0.2' }))
  })

  it('additionne les types : chacun seul, puis les trois ensemble', () => {
    const alone = ['individuel', 'collectifPrive', 'collectifSocial'].map((type) =>
      toBig(reductionOf({ fractionParcRenoveParType: { [type]: '0.2' } })),
    )
    const together = toBig(reductionOf({ fractionParcRenove: '0.2' }))
    const total = alone.reduce((sum, value) => sum.plus(value), toBig('0'))
    expect(total.minus(together).abs().isLessThanOrEqualTo('0.02')).toBe(true)
  })

  it('ne rénove pas un type absent : le logement social seul rapporte moins que tout le parc', () => {
    const social = toBig(reductionOf({ fractionParcRenoveParType: { collectifSocial: '0.5' } }))
    const all = toBig(reductionOf({ fractionParcRenove: '0.5' }))
    expect([social.isGreaterThan(0), social.isLessThan(all)]).toEqual([true, true])
  })

  it('refuse les deux formes ensemble, avec un exemple', () => {
    const issue = issueOf({ fractionParcRenove: '0.2', fractionParcRenoveParType: { individuel: '0.2' } })
    expect(issue).toMatchObject({ code: 'invalid_combination', parameter: 'parameters.fractionParcRenoveParType' })
    expect(issue?.message).toContain('par exemple')
  })

  it('refuse une requête sans aucune des deux formes, avec un exemple', () => {
    const issue = issueOf({})
    expect(issue).toMatchObject({ code: 'invalid_combination', parameter: 'parameters.fractionParcRenove' })
    expect(issue?.message).toContain('par exemple')
  })

  it('refuse un détail vide, avec un exemple', () => {
    const issue = issueOf({ fractionParcRenoveParType: {} })
    expect(issue).toMatchObject({ code: 'invalid_combination', parameter: 'parameters.fractionParcRenoveParType' })
    expect(issue?.message).toContain('par exemple')
  })

  it('refuse un type inconnu', () => {
    expect(issueOf({ fractionParcRenoveParType: { maison: '0.2' } })).toMatchObject({
      code: 'unknown_parameter',
      parameter: 'parameters.fractionParcRenoveParType.maison',
    })
  })

  it('annonce le pourcentage par type parmi les hypothèses', () => {
    const { appliedAssumptions } = estimate({
      id: 'residentiel_renovation',
      territory: TERRITORY,
      parameters: { fractionParcRenoveParType: { collectifSocial: '0.5' } },
    })._unsafeUnwrap()
    expect(appliedAssumptions['renovatedParcByType']?.value).toBe('individuel 0, collectif privé 0, collectif social 0.5')
  })

  it('s’applique aussi dans le scénario résidentiel, dont le premier levier égale le levier seul', () => {
    const parameters = { fractionParcRenoveParType: { individuel: '0.1', collectifSocial: '0.5' } }
    const scenario = combine({ id: 'scenario_residentiel', territory: TERRITORY, parameters: { renovation: parameters } })._unsafeUnwrap()
    expect(scenario.steps[0]?.reduction).toBe(reductionOf(parameters))
  })
})
