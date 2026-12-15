import { err, ok, type Result } from 'neverthrow'
import { describe, expect, it } from 'vitest'
import type { EstimateResult } from '../application/estimate/estimate-result.ts'
import { levelNotComputed, type EstimationError } from '../application/estimate/estimation-error.ts'
import type { ComputedStatus, LeverId } from '../domain/lever-registry.ts'
import { quantity } from '../domain/units.ts'
import { requestedLever, sumLevers } from './sum-levers.ts'

type Run = () => Result<{ estimate: EstimateResult; status: ComputedStatus }, EstimationError>

function lever({
  id,
  reduction,
  status = 'no_open_question',
  assumptions = {},
}: {
  id: LeverId
  reduction: string
  status?: ComputedStatus
  assumptions?: EstimateResult['appliedAssumptions']
}): { lever: LeverId; run: Run } {
  return {
    lever: id,
    run: () =>
      ok({
        estimate: { reduction: quantity<'TonnesCo2ePerYear'>(reduction), appliedAssumptions: assumptions },
        status,
      }),
  }
}

describe('sumLevers', () => {
  it('additionne les réductions : 10,5 + 4,25 = 14,75 tCO2e, chaque étape gardant sa réduction seule', () => {
    const result = sumLevers([
      lever({ id: 'fertilisation_azotee', reduction: '10.5' }),
      lever({ id: 'elevage_durable', reduction: '4.25' }),
    ])._unsafeUnwrap()
    expect(result.combination).toEqual({
      reduction: '14.75',
      steps: [
        { lever: 'fertilisation_azotee', reduction: '10.5', cumulativeReduction: '10.5' },
        { lever: 'elevage_durable', reduction: '4.25', cumulativeReduction: '14.75' },
      ],
    })
  })

  it('n’annonce pas d’émissions de départ : les leviers indépendants ne les exposent pas', () => {
    const result = sumLevers([lever({ id: 'haies', reduction: '1' })])._unsafeUnwrap()
    expect(result.combination).not.toHaveProperty('leverScopeEmissions')
  })

  it('renvoie une réduction nulle sans levier', () => {
    expect(sumLevers([])._unsafeUnwrap()).toEqual({
      combination: { reduction: '0', steps: [] },
      statuses: [],
      appliedAssumptions: {},
    })
  })

  it('garde le signe d’une réduction négative : 5 + (−2) = 3', () => {
    const result = sumLevers([
      lever({ id: 'haies', reduction: '5' }),
      lever({ id: 'produits_bois', reduction: '-2' }),
    ])._unsafeUnwrap()
    expect(result.combination.reduction).toBe('3')
  })

  it('reprend le statut de chaque levier', () => {
    const result = sumLevers([
      lever({ id: 'haies', reduction: '1' }),
      lever({ id: 'occupation_des_sols', reduction: '1', status: 'workaround' }),
    ])._unsafeUnwrap()
    expect(result.statuses).toEqual(['no_open_question', 'workaround'])
  })

  it('réunit les hypothèses appliquées de tous les leviers', () => {
    const assumption = { value: '1', source: 's', limit: 'l' }
    const result = sumLevers([
      lever({ id: 'haies', reduction: '1', assumptions: { a: assumption } }),
      lever({ id: 'produits_bois', reduction: '1', assumptions: { b: assumption } }),
    ])._unsafeUnwrap()
    expect(Object.keys(result.appliedAssumptions)).toEqual(['a', 'b'])
  })

  it('garde les deux hypothèses quand deux leviers annoncent la même clé avec un contenu différent', () => {
    const first = { value: '1', source: 's', limit: 'l' }
    const second = { value: '2', source: 's', limit: 'l' }
    const result = sumLevers([
      lever({ id: 'haies', reduction: '1', assumptions: { shared: first } }),
      lever({ id: 'produits_bois', reduction: '1', assumptions: { shared: second } }),
    ])._unsafeUnwrap()
    expect(result.appliedAssumptions).toEqual({ shared: first, 'produits_bois.shared': second })
  })

  it('ne duplique pas une hypothèse identique annoncée par deux leviers', () => {
    const same = { value: '1', source: 's', limit: 'l' }
    const result = sumLevers([
      lever({ id: 'haies', reduction: '1', assumptions: { shared: same } }),
      lever({ id: 'produits_bois', reduction: '1', assumptions: { shared: same } }),
    ])._unsafeUnwrap()
    expect(Object.keys(result.appliedAssumptions)).toEqual(['shared'])
  })

  it('renvoie l’erreur du premier levier qui échoue', () => {
    const failing = {
      lever: 'elevage_durable' as const,
      run: () => err<never, EstimationError>(levelNotComputed({ lever: 'elevage_durable', level: 'epci' })),
    }
    expect(sumLevers([lever({ id: 'haies', reduction: '1' }), failing])._unsafeUnwrapErr()).toEqual({
      kind: 'level_not_computed',
      lever: 'elevage_durable',
      level: 'epci',
    })
  })
})

describe('requestedLever', () => {
  const estimate = ({ parameters }: { parameters: string }) =>
    ok<EstimateResult, EstimationError>({
      reduction: quantity<'TonnesCo2ePerYear'>(parameters),
      appliedAssumptions: {},
    })

  it('ne demande rien quand le bloc est absent', () => {
    expect(requestedLever({ lever: 'haies', level: 'region', parameters: undefined, estimate })).toEqual([])
  })

  it('calcule le levier demandé avec son statut : haies, région, 12,5 tCO2e', () => {
    const [stage] = requestedLever({ lever: 'haies', level: 'region', parameters: '12.5', estimate })
    const outcome = stage?.run()._unsafeUnwrap()
    expect([outcome?.estimate.reduction.toFixed(), outcome?.status]).toEqual(['12.5', 'no_open_question'])
  })

  it('refuse un niveau que le levier ne calcule pas : élevage durable, EPCI', () => {
    const [stage] = requestedLever({ lever: 'elevage_durable', level: 'epci', parameters: '1', estimate })
    expect(stage?.run()._unsafeUnwrapErr()).toEqual({
      kind: 'level_not_computed',
      lever: 'elevage_durable',
      level: 'epci',
    })
  })
})

