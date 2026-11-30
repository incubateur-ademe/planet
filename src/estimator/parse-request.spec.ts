import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  ISSUE_CODES,
  type InvalidRequest,
  type InvalidRequestIssueCode,
} from '../application/estimate/estimation-error.ts'
import { z } from 'zod'
import { parseRequest, parseWithSchema } from './parse-request.ts'

const haies = (kilometresHaiesCreesParAn: unknown) => ({
  id: 'haies',
  parameters: { kilometresHaiesCreesParAn },
})

const batiments = (parameters: object) => ({
  id: 'batiments_machines_agricoles',
  territory: { level: 'region', code: '84' },
  parameters: {
    fractionReductionElectricite: '0',
    fractionReductionGazNaturel: '0',
    fractionReductionProduitsPetroliers: '0',
    fractionReductionChaleur: '0',
    ...parameters,
  },
})

function codesOf(input: unknown): readonly string[] {
  return parseRequest(input).match(
    () => [],
    ({ issues }) => issues.map(({ code }) => code),
  )
}

describe('code stable de chaque issue de requête invalide', () => {
  it.each([
    ['une requête qui n’est pas un objet', 'pas un objet', ['not_an_object']],
    ['un levier inconnu', { id: 'inconnu' }, ['unknown_lever']],
    ['un paramètre inconnu', { ...haies('1'), parameters: { kilometresHaiesCreesParAn: '1', x: 1 } }, ['unknown_parameter']],
    ['un paramètre absent', haies(undefined), ['required']],
    ['un paramètre nul', haies(null), ['invalid_type']],
    ['un texte qui n’est pas décimal', haies('abc'), ['not_a_decimal']],
    ['une fraction au-dessus de 1', batiments({ fractionReductionGazNaturel: '1.5' }), ['out_of_range']],
    ['une réduction d’électricité au-dessus de 1', batiments({ fractionReductionElectricite: '1.5' }), ['out_of_range']],
    ['une surface négative', { id: 'pratiques_stockantes', parameters: { hectaresCulturesIntermediaires: '-1', hectaresEnherbementPermanentVigne: '0', hectaresInterculturesHivernalesVigne: '0', hectaresAgroforesterie: '0', hectaresAllongementPrairiesTemporaires: '0' } }, ['out_of_range']],
    ['un territoire absent', { ...batiments({}), territory: undefined }, ['required']],
    ['un territoire qui n’est pas un objet', { ...batiments({}), territory: 5 }, ['invalid_type']],
    ['un niveau de territoire inconnu', { ...batiments({}), territory: { level: 'commune', code: '84' } }, ['invalid_value']],
    ['un code de territoire vide', { ...batiments({}), territory: { level: 'region', code: ' ' } }, ['invalid_value']],
    [
      'des parts de chauffage au-dessus de 100 %',
      {
        id: 'residentiel_changement_systeme_chauffage',
        territory: { level: 'region', code: '84' },
        parameters: { fractionCibleElectricite: '0.8', fractionCibleGazNaturel: '0.8' },
      },
      ['invalid_combination'],
    ],
  ])('%s donne %j', (_label, input, expected) => {
    expect(codesOf(input)).toEqual(expected)
  })

  it('ne renvoie que des codes de la liste exposée', () => {
    const error: InvalidRequest = parseRequest({ id: 'inconnu' })._unsafeUnwrapErr()
    for (const { code } of error.issues) expect(ISSUE_CODES).toContain(code)
  })

  it('a pour type la liste des codes', () => {
    expectTypeOf<(typeof ISSUE_CODES)[number]>().toEqualTypeOf<InvalidRequestIssueCode>()
  })
})

const dechetsSobriete = (parameters: unknown) => ({
  id: 'dechets_sobriete',
  territory: { level: 'region', code: '84' },
  parameters,
})

function issuesOf(input: unknown) {
  return parseRequest(input).match(
    () => [],
    ({ issues }) => issues,
  )
}

describe('sobriété des déchets : une réduction commune ou une réduction par mode', () => {
  it.each([
    ['la réduction commune', { fractionReduction: '0.1' }, { storage: '0.1', incineration: '0.1' }],
    [
      'la réduction par mode',
      { fractionReductionStockage: '0.1', fractionReductionIncineration: 0.2 },
      { storage: '0.1', incineration: '0.2' },
    ],
  ])('accepte %s et la ramène à un stockage et une incinération', (_label, parameters, expected) => {
    const parsed = parseRequest(dechetsSobriete(parameters))._unsafeUnwrap()
    expect(JSON.parse(JSON.stringify(parsed))).toMatchObject({ parameters: expected })
  })

  it.each([
    ['un mélange de la valeur commune et d’un champ par mode', { fractionReduction: '0.1', fractionReductionStockage: '0.1' }, 'unknown_parameter', 'parameters.fractionReductionStockage'],
    ['un mélange des trois champs', { fractionReduction: '0.1', fractionReductionStockage: '0.1', fractionReductionIncineration: '0.2' }, 'invalid_combination', 'parameters'],
    ['un seul champ par mode', { fractionReductionStockage: '0.1' }, 'invalid_combination', 'parameters'],
    ['un bloc vide', {}, 'invalid_combination', 'parameters'],
    ['les anciens noms anglais', { storageReductionFraction: '0.1', incinerationReductionFraction: '0.1' }, 'invalid_combination', 'parameters'],
    ['une clé inconnue', { fractionReduction: '0.1', truc: 1 }, 'unknown_parameter', 'parameters.truc'],
    ['une chaîne à la place du bloc', 'x', 'invalid_type', 'parameters'],
  ])('refuse %s avec un message qui donne un exemple de chaque forme', (_label, parameters, code, parameter) => {
    const [issue] = issuesOf(dechetsSobriete(parameters))
    expect(issue).toMatchObject({ code, parameter })
    expect(issue?.message).toContain('par exemple { "fractionReduction": 0.1 }')
    expect(issue?.message).toContain(
      'par exemple { "fractionReductionStockage": 0.1, "fractionReductionIncineration": 0.2 }',
    )
  })

  it.each([
    ['une valeur commune au-dessus de 1', { fractionReduction: '1.5' }, 'out_of_range', 'parameters.fractionReduction'],
    ['une valeur commune qui n’est pas décimale', { fractionReduction: 'abc' }, 'not_a_decimal', 'parameters.fractionReduction'],
    ['une valeur commune booléenne', { fractionReduction: true }, 'invalid_type', 'parameters.fractionReduction'],
    ['un stockage au-dessus de 1, les deux champs étant donnés', { fractionReductionStockage: '9', fractionReductionIncineration: '0.1' }, 'out_of_range', 'parameters.fractionReductionStockage'],
  ])('désigne le champ en cause pour %s', (_label, parameters, code, parameter) => {
    expect(issuesOf(dechetsSobriete(parameters))).toMatchObject([{ code, parameter }])
  })

  it('demande le bloc de paramètres quand il manque', () => {
    expect(issuesOf({ id: 'dechets_sobriete', territory: { level: 'region', code: '84' } })).toMatchObject([
      { code: 'required', parameter: 'parameters' },
    ])
  })
})

describe('parseWithSchema', () => {
  const schema = z.strictObject({ id: z.literal('exemple'), valeur: z.number() })

  it('renvoie la saisie analysée par le schéma donné', () => {
    expect(parseWithSchema(schema, { id: 'exemple', valeur: 2 })._unsafeUnwrap()).toEqual({
      id: 'exemple',
      valeur: 2,
    })
  })

  it('renvoie les mêmes issues qu’une requête de levier invalide', () => {
    expect(
      parseWithSchema(schema, { id: 'exemple', valeur: 'deux', extra: 1 })._unsafeUnwrapErr().issues,
    ).toMatchObject([
      { parameter: 'valeur', code: 'invalid_type' },
      { parameter: 'extra', code: 'unknown_parameter' },
    ])
  })
})

describe('messages des issues, en français', () => {
  function messagesOf(input: unknown): readonly string[] {
    return parseRequest(input).match(
      () => [],
      ({ issues }) => issues.map(({ message }) => message),
    )
  }

  it('demande un paramètre obligatoire absent : paramètre obligatoire absent de la requête', () => {
    expect(messagesOf({ id: 'haies', parameters: {} })).toEqual(['paramètre obligatoire absent de la requête'])
  })

  it('refuse un paramètre inconnu avec la formule de zod en français', () => {
    expect(messagesOf(haiesWithExtra())).toEqual(['Clé non reconnue : "foret"'])
  })

  it('refuse une requête qui n’est pas un objet avec un exemple', () => {
    expect(messagesOf(null)).toEqual(['doit être un objet, par exemple { "id": "haies", "parameters": { … } }'])
  })

  it('refuse un levier inconnu en renvoyant vers le catalogue', () => {
    expect(messagesOf({ id: 'inconnu' })[0]).toContain('LEVERS_CATALOG')
  })

  it('donne un exemple pour un texte qui n’est pas un décimal', () => {
    expect(messagesOf(haies('abc'))[0]).toContain('par exemple 0.25')
  })
})

function haiesWithExtra() {
  return { id: 'haies', parameters: { kilometresHaiesCreesParAn: '1' }, foret: 1 }
}

