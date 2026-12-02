import { err, ok } from 'neverthrow'
import { describe, expect, it } from 'vitest'
import { createDefaultEstimator } from '../create-default-estimator.ts'
import type { Estimate } from './estimate.ts'
import { createSolver } from './solve.ts'

const estimate = createDefaultEstimator()
const solve = createSolver(estimate)

const freightRequest = {
  id: 'transport_marchandises_sobriete_logistique',
  territory: { level: 'region', code: '84' },
  parameters: {},
}

function fakeEstimate(reductionOf: (value: number) => string) {
  return (request: unknown) => {
    const parameters = (request as { parameters: { x: string } }).parameters
    return ok({ reduction: reductionOf(Number(parameters.x)) } as Estimate)
  }
}

const wasteRequest = {
  id: 'dechets_mode_de_traitement',
  territory: { level: 'region', code: '84' },
  parameters: { fractionStockageVersValorisationMatiere: '0.4', fractionIncinerationVersValorisationMatiere: '0.1' },
}

function wasteWith(fractionStockageVersIncineration: string) {
  return {
    ...wasteRequest,
    parameters: { ...wasteRequest.parameters, fractionStockageVersIncineration },
  }
}

const vachesLaitieres = {
  fractionReductionEffectif: '0',
  partsCiblesEffluents: { liquide: '0.4', solide: '0.2', paturage: '0.4', methanisation: '0' },
}

const livestockRequest = {
  id: 'elevage_durable',
  territory: { level: 'region', code: '84' },
  parameters: { animaux: { vachesLaitieres } },
}

function livestockWith(fractionReductionEffectif: string) {
  return {
    ...livestockRequest,
    parameters: { animaux: { vachesLaitieres: { ...vachesLaitieres, fractionReductionEffectif } } },
  }
}

describe('solve', () => {
  describe('avec un paramètre imbriqué', () => {
    const path = 'animaux.vachesLaitieres.fractionReductionEffectif'

    it('cherche la feuille désignée par le chemin', () => {
      const known = estimate(livestockWith('0.5'))._unsafeUnwrap().reduction

      const solution = solve({ request: livestockRequest, solveFor: path, targetReductionTco2e: known })._unsafeUnwrap()

      expect(solution.solveFor).toBe(path)
      expect(solution.value).toBe('0.5')
      expect(solution.estimate.reduction).toBe(known)
    })

    it('cherche une baisse entérique facultative absente de la requête', () => {
      const withEnteric = {
        ...livestockRequest,
        parameters: {
          animaux: { vachesLaitieres: { ...vachesLaitieres, fractionReductionEmissionsEnteriques: '0.2' } },
        },
      }
      const known = estimate(withEnteric)._unsafeUnwrap().reduction

      const solution = solve({ request: livestockRequest, solveFor: 'animaux.vachesLaitieres.fractionReductionEmissionsEnteriques', targetReductionTco2e: known })._unsafeUnwrap()

      expect(solution.value).toBe('0.2')
    })

    it('remonte l’erreur de l’estimateur quand l’animal n’est pas dans la requête', () => {
      const failure = solve({ request: livestockRequest, solveFor: 'animaux.ovins.fractionReductionEffectif', targetReductionTco2e: '1' })._unsafeUnwrapErr()

      expect(failure).toMatchObject({
        kind: 'invalid_request',
        issues: [{ parameter: 'parameters.animaux.ovins.partsCiblesEffluents', code: 'required' }],
      })
    })

    it('remplace un chemin qui traverse une valeur qui n’est pas un objet', () => {
      const failure = solve({ request: { id: 'haies', parameters: { kilometresHaiesCreesParAn: '5' } }, solveFor: 'kilometresHaiesCreesParAn.x', targetReductionTco2e: '1' })._unsafeUnwrapErr()

      expect(failure.kind).toBe('invalid_request')
    })
  })

  describe('avec des fractions liées', () => {
    it('cherche dans la place que laissent les autres paramètres', () => {
      const known = estimate(wasteWith('0.3'))._unsafeUnwrap().reduction

      const solution = solve({ request: wasteRequest, solveFor: 'fractionStockageVersIncineration', targetReductionTco2e: known })._unsafeUnwrap()

      expect(solution.value).toBe('0.3')
      expect(solution.estimate.reduction).toBe(known)
    })

    it('renvoie la réduction au maximum admis quand la cible est plus haute', () => {
      const atMaximum = estimate(wasteWith('0.6'))._unsafeUnwrap().reduction

      const failure = solve({ request: wasteRequest, solveFor: 'fractionStockageVersIncineration', targetReductionTco2e: '99999999' })._unsafeUnwrapErr()

      expect(failure).toMatchObject({ kind: 'unreachable_target', maxReduction: atMaximum })
    })

    it('atteint la réduction du maximum admis', () => {
      const atMaximum = estimate(wasteWith('0.6'))._unsafeUnwrap().reduction

      const solution = solve({ request: wasteRequest, solveFor: 'fractionStockageVersIncineration', targetReductionTco2e: atMaximum })._unsafeUnwrap()

      expect(solution.value).toBe('0.6')
    })
  })

  it('trouve le nombre de kilomètres de haies qui évite une réduction donnée', () => {
    const solution = solve({ request: { id: 'haies', parameters: {} }, solveFor: 'kilometresHaiesCreesParAn', targetReductionTco2e: '117' })._unsafeUnwrap()

    expect(solution.solveFor).toBe('kilometresHaiesCreesParAn')
    expect(solution.value).toBe('100')
    expect(solution.estimate.reduction).toBe('117')
  })

  it('accepte une cible numérique', () => {
    const solution = solve({ request: { id: 'haies', parameters: {} }, solveFor: 'kilometresHaiesCreesParAn', targetReductionTco2e: 11.7 })._unsafeUnwrap()

    expect(solution.value).toBe('10')
  })

  it('trouve une fraction sur un levier territorial et renvoie la valeur la plus courte', () => {
    const solution = solve({ request: freightRequest, solveFor: 'fractionReductionTransportRoutier', targetReductionTco2e: '386410.17' })._unsafeUnwrap()

    expect(solution.value).toBe('0.1')
    expect(solution.estimate.reduction).toBe('386410.17')
    expect(solution.estimate.datasets.length).toBeGreaterThan(0)
  })

  it('ignore la valeur déjà saisie pour le paramètre cherché', () => {
    const request = { id: 'haies', parameters: { kilometresHaiesCreesParAn: '999' } }

    expect(solve({ request: request, solveFor: 'kilometresHaiesCreesParAn', targetReductionTco2e: '117' })._unsafeUnwrap().value).toBe('100')
  })

  it('renvoie zéro quand la cible est la réduction de base', () => {
    const solution = solve({ request: { id: 'haies', parameters: {} }, solveFor: 'kilometresHaiesCreesParAn', targetReductionTco2e: '0' })._unsafeUnwrap()

    expect(solution.value).toBe('0')
  })

  it('refuse une cible au-delà du maximum d’un paramètre borné, et renvoie ce maximum', () => {
    const failure = solve({ request: freightRequest, solveFor: 'fractionReductionTransportRoutier', targetReductionTco2e: '99999999' })._unsafeUnwrapErr()

    expect(failure).toEqual({
      kind: 'unreachable_target',
      solveFor: 'fractionReductionTransportRoutier',
      minReduction: '0',
      maxReduction: '3864101.72',
    })
  })

  it('conclut qu’une cible est hors d’atteinte en quatre appels pour une fraction', () => {
    let calls = 0
    const counting = createSolver((request) => {
      calls += 1
      return estimate(request)
    })

    const failure = counting({
      request: freightRequest,
      solveFor: 'fractionReductionTransportRoutier',
      targetReductionTco2e: '99999999',
    })._unsafeUnwrapErr()

    expect(failure.kind).toBe('unreachable_target')
    expect(calls).toBe(4)
  })

  it('refuse une cible négative', () => {
    const failure = solve({ request: { id: 'haies', parameters: {} }, solveFor: 'kilometresHaiesCreesParAn', targetReductionTco2e: '-1' })._unsafeUnwrapErr()

    expect(failure).toMatchObject({
      kind: 'invalid_request',
      issues: [{ parameter: 'targetReductionTco2e', code: 'out_of_range' }],
    })
  })

  it('refuse une cible qui n’est ni un texte ni un nombre', () => {
    const failure = solve({ request: { id: 'haies', parameters: {} }, solveFor: 'kilometresHaiesCreesParAn', targetReductionTco2e: {} })._unsafeUnwrapErr()

    expect(failure).toMatchObject({
      kind: 'invalid_request',
      issues: [{ parameter: 'targetReductionTco2e', code: 'invalid_type' }],
    })
  })

  it('refuse une cible qui n’est pas un décimal', () => {
    const failure = solve({ request: { id: 'haies', parameters: {} }, solveFor: 'kilometresHaiesCreesParAn', targetReductionTco2e: 'beaucoup' })._unsafeUnwrapErr()

    expect(failure).toMatchObject({
      kind: 'invalid_request',
      issues: [{ parameter: 'targetReductionTco2e', code: 'not_a_decimal' }],
    })
  })

  it('refuse un paramètre inconnu du levier', () => {
    const failure = solve({ request: { id: 'haies', parameters: {} }, solveFor: 'inconnu', targetReductionTco2e: '1' })._unsafeUnwrapErr()

    expect(failure.kind === 'invalid_request' && failure.issues.map(({ code }) => code)).toContain('unknown_parameter')
  })

  it('remonte les paramètres obligatoires manquants du levier', () => {
    const failure = solve({ request: { id: 'transport_marchandises_efficacite', territory: { level: 'region', code: '84' }, parameters: {} }, solveFor: 'fractionApplicationEcoconduite', targetReductionTco2e: '1' })._unsafeUnwrapErr()

    expect(failure).toMatchObject({
      kind: 'invalid_request',
      issues: [{ parameter: 'parameters.augmentationTauxChargement', code: 'required' }],
    })
  })

  it('refuse une requête qui n’est pas un objet', () => {
    const failure = solve({ request: 'pas une requête', solveFor: 'x', targetReductionTco2e: '1' })._unsafeUnwrapErr()

    expect(failure).toMatchObject({ kind: 'invalid_request' })
  })

  it('refuse une requête dont les paramètres ne sont pas un objet', () => {
    const failure = solve({ request: { id: 'haies', parameters: 'x' }, solveFor: 'kilometresHaiesCreesParAn', targetReductionTco2e: '1' })._unsafeUnwrapErr()

    expect(failure.kind).toBe('invalid_request')
  })

  it('remonte l’erreur de l’estimateur à une valeur de départ', () => {
    const failing = createSolver(() => err({ kind: 'missing_data', dataset: 'd', key: 'k' }))

    expect(failing({ request: { parameters: {} }, solveFor: 'x', targetReductionTco2e: '1' })._unsafeUnwrapErr().kind).toBe('missing_data')
  })

  describe('avec un estimateur simulé', () => {
    const request = { parameters: {} }

    it('refuse un paramètre dont la réduction baisse', () => {
      const decreasing = createSolver(fakeEstimate((x) => String(0 - x)))

      expect(decreasing({ request: request, solveFor: 'x', targetReductionTco2e: '5' })._unsafeUnwrapErr()).toEqual({
        kind: 'non_monotonic_parameter',
        solveFor: 'x',
      })
    })

    it('cherche au-delà de 1 quand le paramètre n’a pas de borne haute', () => {
      const unbounded = createSolver(fakeEstimate((x) => String(x * 4)))

      expect(unbounded({ request: request, solveFor: 'x', targetReductionTco2e: '40' })._unsafeUnwrap().value).toBe('10')
    })

    it('renvoie le maximum quand la réduction plafonne', () => {
      const capped = createSolver(fakeEstimate((x) => String(Math.min(x, 3))))

      expect(capped({ request: request, solveFor: 'x', targetReductionTco2e: '10' })._unsafeUnwrapErr()).toEqual({
        kind: 'unreachable_target',
        solveFor: 'x',
        minReduction: '0',
        maxReduction: '3',
      })
    })

    it('remonte une erreur de l’estimateur à une valeur plus haute', () => {
      const failingAboveOne = createSolver((request) => {
        const { x } = (request as { parameters: { x: string } }).parameters
        return Number(x) > 1
          ? err({ kind: 'missing_data', dataset: 'd', key: 'k' } as const)
          : ok({ reduction: x } as Estimate)
      })

      expect(failingAboveOne({ request: request, solveFor: 'x', targetReductionTco2e: '5' })._unsafeUnwrapErr().kind).toBe('missing_data')
    })

    it('cherche sous la borne qu’impose un autre paramètre', () => {
      const sharingTheUnit = createSolver((request) => {
        const { x } = (request as { parameters: { x: string } }).parameters
        return Number(x) > 0.6
          ? err({
              kind: 'invalid_request',
              issues: [{ parameter: 'parameters.y', code: 'invalid_combination', message: 'doit être au plus 1, par exemple 0.25 pour une baisse de 25 %' }],
            } as const)
          : ok({ reduction: String(Math.round(Number(x) * 1000) / 100) } as Estimate)
      })

      expect(sharingTheUnit({ request: request, solveFor: 'x', targetReductionTco2e: '5' })._unsafeUnwrap().value).toBe('0.5')
      expect(sharingTheUnit({ request: request, solveFor: 'x', targetReductionTco2e: '7' })._unsafeUnwrapErr()).toEqual({
        kind: 'unreachable_target',
        solveFor: 'x',
        minReduction: '0',
        maxReduction: '6',
      })
    })

    it('refuse une cible en dessous de la réduction de base', () => {
      const offset = createSolver(fakeEstimate((x) => String(x + 5)))

      expect(offset({ request: request, solveFor: 'x', targetReductionTco2e: '2' })._unsafeUnwrapErr()).toEqual({
        kind: 'unreachable_target',
        solveFor: 'x',
        minReduction: '5',
        maxReduction: '6',
      })
    })

    it('refuse une réduction qui saute la cible', () => {
      const stepped = createSolver(fakeEstimate((x) => (x < 0.5 ? '0' : '10')))

      expect(stepped({ request: request, solveFor: 'x', targetReductionTco2e: '5' })._unsafeUnwrapErr()).toEqual({
        kind: 'non_monotonic_parameter',
        solveFor: 'x',
      })
    })

    it('écarte les arrondis que l’estimateur refuse', () => {
      const rejectingRoundedValues = (request: unknown) => {
        const { x } = (request as { parameters: { x: string } }).parameters
        return x === '0.3' || x === '0.31'
          ? err({ kind: 'invalid_request', issues: [] } as const)
          : ok({ reduction: (Number(x) * 10).toFixed(2) } as Estimate)
      }

      expect(createSolver(rejectingRoundedValues)({ request: request, solveFor: 'x', targetReductionTco2e: '3.14' })._unsafeUnwrap().value).toBe('0.314')
    })

    it('arrondit la cible comme une réduction', () => {
      const linear = createSolver(fakeEstimate((x) => (x * 2).toFixed(2)))

      expect(linear({ request: request, solveFor: 'x', targetReductionTco2e: '1.005' })._unsafeUnwrap().estimate.reduction).toBe('1.01')
    })
  })
})

describe('createSolver, entrée non validée (le solveur ne lève jamais)', () => {
  const untrustedSolve: (input: unknown) => ReturnType<typeof solve> = createSolver(estimate)
  const haiesRequest = { id: 'haies', parameters: { kilometresHaiesCreesParAn: '1' } }
  const ALL_MISSING = [
    ['request', 'required'],
    ['solveFor', 'required'],
    ['targetReductionTco2e', 'required'],
  ]

  it.each([
    ['solveFor absent', { request: haiesRequest, targetReductionTco2e: '1' }, [['solveFor', 'required']]],
    ['solveFor qui n’est pas un texte', { request: haiesRequest, solveFor: 3, targetReductionTco2e: '1' }, [['solveFor', 'invalid_type']]],
    ['solveFor vide', { request: haiesRequest, solveFor: '', targetReductionTco2e: '1' }, [['solveFor', 'invalid_value']]],
    ['request absent', { solveFor: 'kilometresHaiesCreesParAn', targetReductionTco2e: '1' }, [['request', 'required']]],
    ['cible absente', { request: haiesRequest, solveFor: 'kilometresHaiesCreesParAn' }, [['targetReductionTco2e', 'required']]],
    ['objet vide', {}, ALL_MISSING],
    ['null', null, ALL_MISSING],
    ['undefined', undefined, ALL_MISSING],
    ['nombre', 3, ALL_MISSING],
    ['tableau', [], ALL_MISSING],
    ['texte', 'x', ALL_MISSING],
  ])('renvoie invalid_request sans lever pour %s, une issue par champ fautif', (_label, input, expected) => {
    const result = untrustedSolve(input)
    const issues = result.isErr() && result.error.kind === 'invalid_request' ? result.error.issues : []
    expect(issues.map(({ parameter, code }) => [parameter, code])).toEqual(expected)
    expect(issues.every(({ message }) => message.includes('par exemple'))).toBe(true)
  })
})
