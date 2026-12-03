import { Ajv2020 } from 'ajv/dist/2020.js'
import { describe, expect, expectTypeOf, it } from 'vitest'
import type { z } from 'zod'
import { createDefaultCombiner } from '../create-default-combiner.ts'
import { createDefaultEstimator } from '../create-default-estimator.ts'
import { levels } from '../domain/territory.ts'
import type { Estimate } from './estimate.ts'
import { combinationRequestSchema, type CombinationEstimate, type ProjectionEvolution } from './combine.ts'
import type { PROJECTION_EVOLUTIONS } from './combination.ts'
import {
  COMBINE_REQUEST_JSON_SCHEMA,
  COMBINE_RESPONSE_JSON_SCHEMA,
  ESTIMATE_REQUEST_JSON_SCHEMA,
  ESTIMATE_RESPONSE_JSON_SCHEMA,
  SOLUTION_JSON_SCHEMA,
  SOLVE_REQUEST_JSON_SCHEMA,
} from './json-schemas.ts'
import { LEVERS_CATALOG } from './levers-catalog.ts'
import { combinationEstimateSchema, type estimateResponseSchema, type solutionSchema } from './response-schemas.ts'
import { createSolver, type Solution } from './solve.ts'

const DIALECT = 'https://json-schema.org/draft/2020-12/schema'

const estimate = createDefaultEstimator()
const solve = createSolver(estimate)

const territory = { level: 'region', code: '84' }
const FRACTION = '0.1'

type Fixture = { readonly request: Record<string, unknown>; readonly solveFor: string }

function fixture(id: string, parameters: object, solveFor: string, withTerritory = true): Fixture {
  return { request: { id, ...(withTerritory ? { territory } : {}), parameters }, solveFor }
}

const FIXTURES: Readonly<Record<string, Fixture>> = {
  batiments_machines_agricoles: fixture(
    'batiments_machines_agricoles',
    {
      fractionReductionElectricite: FRACTION,
      fractionReductionGazNaturel: FRACTION,
      fractionReductionProduitsPetroliers: FRACTION,
      fractionReductionChaleur: FRACTION,
    },
    'fractionReductionProduitsPetroliers',
  ),
  dechets_mode_de_traitement: fixture(
    'dechets_mode_de_traitement',
    {
      fractionStockageVersIncineration: FRACTION,
      fractionStockageVersValorisationMatiere: FRACTION,
      fractionIncinerationVersValorisationMatiere: FRACTION,
    },
    'fractionStockageVersIncineration',
  ),
  dechets_sobriete: fixture(
    'dechets_sobriete',
    { fractionReduction: FRACTION },
    'fractionReduction',
  ),
  elevage_durable: fixture(
    'elevage_durable',
    {
      animaux: {
        vachesLaitieres: {
          fractionReductionEffectif: FRACTION,
          partsCiblesEffluents: { liquide: '0.4', solide: '0.2', paturage: '0.4', methanisation: '0' },
        },
      },
    },
    'animaux.vachesLaitieres.fractionReductionEffectif',
  ),
  fertilisation_azotee: fixture(
    'fertilisation_azotee',
    { fractionReductionAzote: FRACTION },
    'fractionReductionAzote',
  ),
  haies: fixture('haies', { kilometresHaiesCreesParAn: '10' }, 'kilometresHaiesCreesParAn', false),
  occupation_des_sols: fixture(
    'occupation_des_sols',
    {
      hectaresBoisementParAn: '10',
      hectaresZonesHumidesParAn: '10',
      hectaresDesimpermeabilisationParAn: '10',
      anneesHorizon: '10',
    },
    'hectaresBoisementParAn',
  ),
  pratiques_stockantes: fixture(
    'pratiques_stockantes',
    {
      hectaresCulturesIntermediaires: '10',
      hectaresEnherbementPermanentVigne: '10',
      hectaresInterculturesHivernalesVigne: '10',
      hectaresAgroforesterie: '10',
      hectaresAllongementPrairiesTemporaires: '10',
    },
    'hectaresCulturesIntermediaires',
    false,
  ),
  produits_bois: fixture('produits_bois', { augmentationProductionBois: FRACTION }, 'augmentationProductionBois'),
  reseaux_chaleur: fixture(
    'reseaux_chaleur',
    { fractionReductionFacteurEmission: FRACTION },
    'fractionReductionFacteurEmission',
  ),
  residentiel_changement_systeme_chauffage: fixture(
    'residentiel_changement_systeme_chauffage',
    { fractionCibleElectricite: '0.5' },
    'fractionCibleElectricite',
  ),
  residentiel_renovation: fixture(
    'residentiel_renovation',
    { fractionParcRenove: FRACTION },
    'fractionParcRenove',
  ),
  residentiel_sobriete: fixture(
    'residentiel_sobriete',
    { fractionMenagesSobres: FRACTION, fractionReductionConsommation: FRACTION },
    'fractionMenagesSobres',
  ),
  transport_marchandises_efficacite: fixture(
    'transport_marchandises_efficacite',
    { fractionApplicationEcoconduite: FRACTION, augmentationTauxChargement: FRACTION },
    'fractionApplicationEcoconduite',
  ),
  transport_marchandises_electrification: fixture(
    'transport_marchandises_electrification',
    { fractionParcElectrifieSupplementaire: FRACTION },
    'fractionParcElectrifieSupplementaire',
  ),
  transport_marchandises_report_modal: fixture(
    'transport_marchandises_report_modal',
    { fractionRouteVersFerroviaire: FRACTION, fractionRouteVersFluvial: '0.05' },
    'fractionRouteVersFerroviaire',
  ),
  transport_marchandises_sobriete_logistique: fixture(
    'transport_marchandises_sobriete_logistique',
    { fractionReductionTransportRoutier: FRACTION },
    'fractionReductionTransportRoutier',
  ),
  transport_personnes_efficacite: fixture(
    'transport_personnes_efficacite',
    {
      fractionApplicationEcoconduiteVoiture: FRACTION,
      fractionApplicationEcoconduiteBus: FRACTION,
      augmentationOccupationVoiture: FRACTION,
      augmentationOccupationBus: FRACTION,
    },
    'fractionApplicationEcoconduiteVoiture',
  ),
  transport_personnes_electrification: fixture(
    'transport_personnes_electrification',
    { fractionElectrificationVoiture: FRACTION, fractionElectrificationBus: FRACTION },
    'fractionElectrificationVoiture',
  ),
  transport_personnes_report_modal: fixture(
    'transport_personnes_report_modal',
    {
      fractionVoitureVersTransportsCollectifs: FRACTION,
      fractionVoitureVersModesActifs: FRACTION,
      fractionTransportsCollectifsVersModesActifs: FRACTION,
    },
    'fractionVoitureVersTransportsCollectifs',
  ),
  transport_personnes_sobriete_deplacements: fixture(
    'transport_personnes_sobriete_deplacements',
    { fractionReductionDistanceDomicileTravail: FRACTION },
    'fractionReductionDistanceDomicileTravail',
  ),
}

const ajv = new Ajv2020()
const validateEstimateRequest = ajv.compile(ESTIMATE_REQUEST_JSON_SCHEMA)
const validateSolveRequest = ajv.compile(SOLVE_REQUEST_JSON_SCHEMA)
const validateEstimateResponse = ajv.compile(ESTIMATE_RESPONSE_JSON_SCHEMA)
const validateSolution = ajv.compile(SOLUTION_JSON_SCHEMA)
const validateCombineRequest = ajv.compile(COMBINE_REQUEST_JSON_SCHEMA)
const validateCombineResponse = ajv.compile(COMBINE_RESPONSE_JSON_SCHEMA)
const combine = createDefaultCombiner()

const SCENARIO_FIXTURES: Readonly<Record<string, Record<string, unknown>>> = {
  scenario_dechets: { id: 'scenario_dechets', territory, parameters: { sobriete: { fractionReduction: FRACTION } } },
  scenario_marchandises: {
    id: 'scenario_marchandises',
    territory,
    parameters: { sobrieteLogistique: { fractionReductionTransportRoutier: FRACTION } },
  },
  scenario_personnes: {
    id: 'scenario_personnes',
    territory,
    parameters: {
      fractionFerroviaireTransportsCollectifs: FRACTION,
      sobrieteDeplacements: { fractionReductionDistanceDomicileTravail: FRACTION },
    },
  },
  scenario_residentiel: {
    id: 'scenario_residentiel',
    territory,
    parameters: { renovation: { fractionParcRenove: FRACTION }, projection: { anneeHorizon: 2030, evolutionPopulation: '0.05' } },
  },
  scenario_agriculture: {
    id: 'scenario_agriculture',
    territory,
    parameters: { fertilisationAzotee: { fractionReductionAzote: FRACTION } },
  },
  scenario_utcatf: { id: 'scenario_utcatf', territory, parameters: { haies: { kilometresHaiesCreesParAn: '10' } } },
}

const SCENARIO_IDS = combinationRequestSchema.options.map(({ shape }) => shape.id.value)

const SCENARIO_PROJECTIONS: Readonly<Record<string, Record<string, unknown>>> = {
  scenario_dechets: { evolutionPopulation: '0.04', anneeHorizon: 2030 },
  scenario_marchandises: { evolutionPopulation: '0.04', anneeHorizon: 2030 },
  scenario_personnes: { evolutionPopulation: '0.04', anneeHorizon: 2030 },
  scenario_residentiel: { evolutionPopulation: '0.04', anneeHorizon: 2030 },
  scenario_agriculture: { anneeHorizon: 2030 },
  scenario_utcatf: { anneeHorizon: 2030 },
}

function withProjection(id: string): Record<string, unknown> {
  const request = scenarioFixtureOf(id)
  const projection = SCENARIO_PROJECTIONS[id] ?? fail(`projection manquante : ${id}`)
  return { ...request, parameters: { ...Object(request['parameters']), projection } }
}

function withoutProjection(id: string): Record<string, unknown> {
  const request = scenarioFixtureOf(id)
  return { ...request, parameters: { ...Object(request['parameters']), projection: undefined } }
}

function combinedJsonOf(request: Record<string, unknown>): CombinationEstimate {
  const json: unknown = JSON.parse(JSON.stringify(combine(request)._unsafeUnwrap()))
  return combinationEstimateSchema.parse(json)
}

function scenarioFixtureOf(id: string): Record<string, unknown> {
  return SCENARIO_FIXTURES[id] ?? fail(`fixture manquante : ${id}`)
}

function estimateOf(leverId: string): Estimate {
  const { request } = FIXTURES[leverId] ?? fail(`fixture manquante : ${leverId}`)
  return estimate(request)._unsafeUnwrap()
}

function solutionOf(leverId: string): Solution {
  const { request, solveFor } = FIXTURES[leverId] ?? fail(`fixture manquante : ${leverId}`)
  return solve({ request, solveFor, targetReductionTco2e: estimateOf(leverId).reduction })._unsafeUnwrap()
}

function fail(message: string): never {
  throw new Error(message)
}

describe('JSON Schema exportés', () => {
  it.each([
    ['ESTIMATE_REQUEST_JSON_SCHEMA', ESTIMATE_REQUEST_JSON_SCHEMA],
    ['SOLVE_REQUEST_JSON_SCHEMA', SOLVE_REQUEST_JSON_SCHEMA],
    ['ESTIMATE_RESPONSE_JSON_SCHEMA', ESTIMATE_RESPONSE_JSON_SCHEMA],
    ['SOLUTION_JSON_SCHEMA', SOLUTION_JSON_SCHEMA],
    ['COMBINE_REQUEST_JSON_SCHEMA', COMBINE_REQUEST_JSON_SCHEMA],
    ['COMBINE_RESPONSE_JSON_SCHEMA', COMBINE_RESPONSE_JSON_SCHEMA],
  ])('%s est un JSON Schema 2020-12 valide, autonome et gelé', (_name, schema) => {
    const text = JSON.stringify(schema)

    expect(schema['$schema']).toBe(DIALECT)
    expect(text.split('"$schema"')).toHaveLength(2)
    expect(text).not.toContain('"$ref"')
    expect(ajv.validateSchema(schema)).toBe(true)
    expect(Object.isFrozen(schema)).toBe(true)
  })

  it('la fixture de chaque levier du catalogue existe, et seulement elles', () => {
    expect(Object.keys(FIXTURES).toSorted()).toEqual(LEVERS_CATALOG.map(({ id }) => id).toSorted())
  })

  describe('ESTIMATE_REQUEST_JSON_SCHEMA', () => {
    it.each(LEVERS_CATALOG.map(({ id }) => id))('accepte la requête valide de %s', (id) => {
      const { request } = FIXTURES[id] ?? fail(`fixture manquante : ${id}`)

      expect(validateEstimateRequest(request), JSON.stringify(validateEstimateRequest.errors)).toBe(true)
    })

    it('refuse un levier inconnu', () => {
      expect(validateEstimateRequest({ id: 'inconnu', territory, parameters: {} })).toBe(false)
    })

    it('refuse un paramètre inconnu', () => {
      const { request } = FIXTURES['haies'] ?? fail('fixture manquante : haies')

      expect(validateEstimateRequest({ ...request, parameters: { kilometresHaiesCreesParAn: '10', inconnu: '1' } })).toBe(false)
    })

    it('refuse un paramètre obligatoire manquant', () => {
      expect(validateEstimateRequest({ id: 'residentiel_renovation', territory, parameters: {} })).toBe(false)
    })

    it('refuse un territoire pour un levier qui n’en prend pas', () => {
      expect(validateEstimateRequest({ id: 'haies', territory, parameters: { kilometresHaiesCreesParAn: '10' } })).toBe(false)
    })

    it('exige un territoire pour un levier qui en prend un', () => {
      expect(validateEstimateRequest({ id: 'residentiel_renovation', parameters: { fractionParcRenove: '0.1' } })).toBe(false)
    })

    it.each(levels)('accepte le niveau %s', (level) => {
      const request = { id: 'residentiel_renovation', territory: { level, code: '84' }, parameters: { fractionParcRenove: '0.1' } }

      expect(validateEstimateRequest(request)).toBe(true)
    })

    it('refuse un niveau inconnu et un code vide', () => {
      const parameters = { fractionParcRenove: '0.1' }

      expect(validateEstimateRequest({ id: 'residentiel_renovation', territory: { level: 'commune', code: '84' }, parameters })).toBe(false)
      expect(validateEstimateRequest({ id: 'residentiel_renovation', territory: { level: 'region', code: '' }, parameters })).toBe(false)
    })

    it('accepte une valeur décimale en nombre et refuse un texte qui n’en est pas un', () => {
      const request = (value: unknown) => ({ id: 'residentiel_renovation', territory, parameters: { fractionParcRenove: value } })

      expect(validateEstimateRequest(request(0.1))).toBe(true)
      expect(validateEstimateRequest(request('abc'))).toBe(false)
    })
  })

  describe('SOLVE_REQUEST_JSON_SCHEMA', () => {
    it.each(LEVERS_CATALOG.map(({ id }) => id))('accepte l’entrée de solve de %s', (id) => {
      const { request, solveFor } = FIXTURES[id] ?? fail(`fixture manquante : ${id}`)
      const input = { request, solveFor, targetReductionTco2e: estimateOf(id).reduction }

      expect(validateSolveRequest(input), JSON.stringify(validateSolveRequest.errors)).toBe(true)
    })

    it('limite solveFor aux paramètres cherchables du levier', () => {
      const { request } = FIXTURES['residentiel_sobriete'] ?? fail('fixture manquante : residentiel_sobriete')

      expect(validateSolveRequest({ request, solveFor: 'fractionReductionConsommation', targetReductionTco2e: '1' })).toBe(true)
      expect(validateSolveRequest({ request, solveFor: 'anneesHorizon', targetReductionTco2e: '1' })).toBe(false)
    })

    it('n’exige pas le paramètre qui est l’inconnue', () => {
      const request = { id: 'residentiel_renovation', territory, parameters: {} }

      expect(validateSolveRequest({ request, solveFor: 'fractionParcRenove', targetReductionTco2e: '1' })).toBe(true)
    })

    it('accepte une cible en nombre et refuse un texte qui n’est pas un décimal', () => {
      const { request, solveFor } = FIXTURES['haies'] ?? fail('fixture manquante : haies')

      expect(validateSolveRequest({ request, solveFor, targetReductionTco2e: 117 })).toBe(true)
      expect(validateSolveRequest({ request, solveFor, targetReductionTco2e: 'beaucoup' })).toBe(false)
    })

    it('refuse un levier inconnu, une clé inconnue et une entrée incomplète', () => {
      const { request, solveFor } = FIXTURES['haies'] ?? fail('fixture manquante : haies')

      expect(validateSolveRequest({ request: { id: 'inconnu', parameters: {} }, solveFor, targetReductionTco2e: '1' })).toBe(false)
      expect(validateSolveRequest({ request, solveFor, targetReductionTco2e: '1', autre: 1 })).toBe(false)
      expect(validateSolveRequest({ request, solveFor })).toBe(false)
    })
  })

  describe('réponses réelles', () => {
    it.each(LEVERS_CATALOG.map(({ id }) => id))('l’estimation de %s valide ESTIMATE_RESPONSE_JSON_SCHEMA', (id) => {
      const result = estimateOf(id)

      expect(validateEstimateResponse(result), JSON.stringify(validateEstimateResponse.errors)).toBe(true)
    })

    it.each(LEVERS_CATALOG.map(({ id }) => id))('la solution de %s valide SOLUTION_JSON_SCHEMA', (id) => {
      const result = solutionOf(id)

      expect(validateSolution(result), JSON.stringify(validateSolution.errors)).toBe(true)
    })

    it.each(LEVERS_CATALOG.map(({ id }) => id))('l’estimation et la solution de %s sont gelées et sérialisables telles quelles', (id) => {
      const estimation = estimateOf(id)
      const solution = solutionOf(id)

      expect(Object.isFrozen(estimation)).toBe(true)
      expect(Object.isFrozen(solution)).toBe(true)
      expect(JSON.parse(JSON.stringify(estimation))).toEqual(estimation)
      expect(JSON.parse(JSON.stringify(solution))).toEqual(solution)
    })

    it('refuse une réponse dont la réduction n’est pas un texte décimal', () => {
      expect(validateEstimateResponse({ ...estimateOf('haies'), reduction: 11.7 })).toBe(false)
      expect(validateEstimateResponse({ ...estimateOf('haies'), reduction: '1e3' })).toBe(false)
    })

    it('refuse une réponse avec un champ en trop ou un statut inconnu', () => {
      expect(validateEstimateResponse({ ...estimateOf('haies'), extra: 1 })).toBe(false)
      expect(validateEstimateResponse({ ...estimateOf('haies'), status: 'not_computed' })).toBe(false)
    })
  })

  describe('COMBINE_REQUEST_JSON_SCHEMA', () => {
    it('la fixture de chaque scénario existe, et seulement elles', () => {
      expect(Object.keys(SCENARIO_FIXTURES).toSorted()).toEqual(SCENARIO_IDS.toSorted())
    })

    it.each(SCENARIO_IDS)('accepte la requête de %s, comme le validateur du combineur', (id) => {
      const request = scenarioFixtureOf(id)

      expect(validateCombineRequest(request), JSON.stringify(validateCombineRequest.errors)).toBe(true)
      expect(combinationRequestSchema.safeParse(request).success).toBe(true)
    })

    it.each([
      ['un scénario inconnu', { id: 'scenario_inconnu', territory, parameters: {} }],
      ['un levier comme scénario', { id: 'haies', parameters: { kilometresHaiesCreesParAn: '10' } }],
      ['une requête sans territoire', { id: 'scenario_dechets', parameters: {} }],
      ['un bloc inconnu', { id: 'scenario_dechets', territory, parameters: { inconnu: {} } }],
      ['un paramètre inconnu dans un bloc', { id: 'scenario_dechets', territory, parameters: { sobriete: { inconnu: FRACTION } } }],
      ['un bloc d’un autre scénario', { id: 'scenario_dechets', territory, parameters: { haies: { kilometresHaiesCreesParAn: '10' } } }],
      ['un décimal qui n’en est pas un', { id: 'scenario_dechets', territory, parameters: { sobriete: { fractionReduction: 'abc' } } }],
    ])('refuse %s, comme le validateur du combineur', (_case, request) => {
      expect(validateCombineRequest(request)).toBe(false)
      expect(combinationRequestSchema.safeParse(request).success).toBe(false)
    })

    it('accepte un décimal en nombre', () => {
      const request = { id: 'scenario_dechets', territory, parameters: { sobriete: { fractionReduction: 0.1 } } }

      expect(validateCombineRequest(request)).toBe(true)
      expect(combinationRequestSchema.safeParse(request).success).toBe(true)
    })
  })

  describe('COMBINE_RESPONSE_JSON_SCHEMA', () => {
    it.each(SCENARIO_IDS)('accepte la réponse réelle de %s, sans et avec projection', (id) => {
      const responses = [withoutProjection(id), withProjection(id)].map(combinedJsonOf)

      responses.forEach((response) => {
        expect(validateCombineResponse(response), JSON.stringify(validateCombineResponse.errors)).toBe(true)
      })
    })

    it('refuse une étape de projection inconnue et une réduction qui n’est pas un texte décimal', () => {
      const response = combinedJsonOf(withProjection('scenario_dechets'))
      const unknownEvolution = { ...response, projection: { ...response.projection, steps: [{ evolution: 'inconnue', reduction: '1', cumulativeReduction: '1' }] } }

      expect(validateCombineResponse(unknownEvolution)).toBe(false)
      expect(validateCombineResponse({ ...response, reduction: 12 })).toBe(false)
    })

    it('refuse un champ en trop et un levier inconnu dans les étapes', () => {
      const response = combinedJsonOf(scenarioFixtureOf('scenario_dechets'))

      expect(validateCombineResponse({ ...response, inconnu: '1' })).toBe(false)
      expect(validateCombineResponse({ ...response, steps: [{ lever: 'inconnu', reduction: '1', cumulativeReduction: '1' }] })).toBe(false)
    })
  })

  describe('schémas zod internes', () => {
    it('produisent des valeurs qui sont des Estimate et des Solution', () => {
      expectTypeOf<z.output<typeof estimateResponseSchema>>().toExtend<Estimate>()
      expectTypeOf<z.output<typeof solutionSchema>>().toExtend<Solution>()
    })

    it('décrivent exactement CombinationEstimate et ProjectionEvolution', () => {
      expectTypeOf<z.output<typeof combinationEstimateSchema>>().toExtend<CombinationEstimate>()
      expectTypeOf<CombinationEstimate>().toExtend<z.output<typeof combinationEstimateSchema>>()
      expectTypeOf<(typeof PROJECTION_EVOLUTIONS)[number]>().toEqualTypeOf<ProjectionEvolution>()
    })
  })
})
