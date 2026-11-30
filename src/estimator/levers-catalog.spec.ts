import { describe, expect, it } from 'vitest'
import { getStatus, LEVERS } from '../domain/lever-registry.ts'
import { levels } from '../domain/territory.ts'
import { LEVERS_CATALOG, type LeverCatalogEntry } from './levers-catalog.ts'

const entryOf = (id: string): LeverCatalogEntry => {
  const entry = LEVERS_CATALOG.find((candidate) => candidate.id === id)
  if (entry === undefined) throw new Error(`levier absent du catalogue : ${id}`)
  return entry
}

function propertyAt(schema: unknown, path: readonly string[]): unknown {
  const [name, ...rest] = path
  if (name === undefined) return schema
  const properties: unknown = Reflect.get(Object(schema), 'properties')
  const child: unknown = Reflect.get(Object(properties), name)
  if (child !== undefined) return propertyAt(child, rest)
  const branches: unknown = Reflect.get(Object(schema), 'anyOf')
  if (!Array.isArray(branches)) return undefined
  return branches
    .map((branch: unknown) => propertyAt(branch, path))
    .find((found: unknown) => found !== undefined)
}

function refusesUnknownParameters(schema: unknown): boolean {
  const branches: unknown = Reflect.get(Object(schema), 'anyOf')
  if (Array.isArray(branches)) return branches.every((branch: unknown) => refusesUnknownParameters(branch))
  return Reflect.get(Object(schema), 'additionalProperties') === false
}

describe('LEVERS_CATALOG', () => {
  it('liste les 21 leviers du registre, chacun une fois', () => {
    expect(LEVERS_CATALOG.map(({ id }) => id).toSorted()).toEqual(Object.keys(LEVERS).toSorted())
    expect(LEVERS_CATALOG).toHaveLength(21)
  })

  it('reprend le statut de chaque niveau dans le registre', () => {
    for (const entry of LEVERS_CATALOG)
      for (const level of levels)
        expect(entry.levels[level]).toBe(getStatus({ lever: entry.id, level }))
  })

  it('ne demande pas de territoire pour haies et pratiques_stockantes, et pour eux seuls', () => {
    const withoutTerritory = LEVERS_CATALOG.filter(({ territoryRequired }) => !territoryRequired)
    expect(withoutTerritory.map(({ id }) => id).toSorted()).toEqual(['haies', 'pratiques_stockantes'])
  })

  it('décrit les paramètres de haies en JSON Schema, la chaîne décimale avec son motif', () => {
    expect(entryOf('haies').parametersJsonSchema).toMatchObject({
      type: 'object',
      required: ['kilometresHaiesCreesParAn'],
      additionalProperties: false,
      properties: {
        kilometresHaiesCreesParAn: {
          anyOf: [{ type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' }, { type: 'number' }],
        },
      },
    })
  })

  it('décrit les bornes d’une fraction et d’une réduction dans la description du paramètre', () => {
    expect(entryOf('batiments_machines_agricoles').parametersJsonSchema).toMatchObject({
      properties: {
        fractionReductionGazNaturel: { description: 'Fraction décimale de 0 à 1, en texte ou en nombre' },
        fractionReductionElectricite: {
          description: 'Réduction décimale au plus égale à 1 ; une valeur négative est une hausse',
        },
      },
    })
  })

  it('marque les paramètres facultatifs hors de required', () => {
    expect(entryOf('transport_marchandises_report_modal').parametersJsonSchema).toMatchObject({
      required: ['fractionRouteVersFerroviaire', 'fractionRouteVersFluvial'],
    })
  })

  it('refuse tout paramètre inconnu pour chaque levier, comme l’estimateur', () => {
    for (const { id, parametersJsonSchema } of LEVERS_CATALOG)
      expect(refusesUnknownParameters(parametersJsonSchema), id).toBe(true)
  })

  describe('solvableParameters', () => {
    it('liste le paramètre unique de haies', () => {
      expect(entryOf('haies').solvableParameters).toEqual(['kilometresHaiesCreesParAn'])
    })

    it('liste les paramètres décimaux de la sobriété résidentielle', () => {
      expect(entryOf('residentiel_sobriete').solvableParameters).toEqual([
        'fractionMenagesSobres',
        'fractionReductionConsommation',
      ])
    })

    it('liste les feuilles décimales des animaux d’elevage_durable, chemin pointé', () => {
      const { solvableParameters } = entryOf('elevage_durable')

      expect(solvableParameters).toHaveLength(19)
      expect(solvableParameters).toContain('animaux.vachesLaitieres.fractionReductionEffectif')
      expect(solvableParameters).toContain('animaux.ovins.fractionReductionEmissionsEnteriques')
    })

    it('écarte la baisse entérique des volailles, dont le facteur entérique est nul', () => {
      const { solvableParameters } = entryOf('elevage_durable')

      expect(solvableParameters).toContain('animaux.poulesPondeuses.fractionReductionEffectif')
      expect(solvableParameters).not.toContain('animaux.poulesPondeuses.fractionReductionEmissionsEnteriques')
      expect(solvableParameters).not.toContain('animaux.pouletsDeChair.fractionReductionEmissionsEnteriques')
      expect(solvableParameters).not.toContain('animaux.autresVolailles.fractionReductionEmissionsEnteriques')
    })

    it('écarte les parts de lisier, qui font 100 % ensemble', () => {
      expect(entryOf('elevage_durable').solvableParameters.some((path) => path.includes('partsCiblesEffluents'))).toBe(false)
    })

    it('écarte la durée, la part de ferroviaire, la cyclologistique et les parts cibles dont la réduction baisse', () => {
      expect(entryOf('occupation_des_sols').solvableParameters).not.toContain('anneesHorizon')
      expect(entryOf('transport_personnes_efficacite').solvableParameters).not.toContain('fractionFerroviaireTransportsCollectifs')
      expect(entryOf('transport_marchandises_report_modal').solvableParameters).toEqual([
        'fractionRouteVersFerroviaire',
        'fractionRouteVersFluvial',
      ])
      expect(entryOf('residentiel_changement_systeme_chauffage').solvableParameters).toEqual([
        'fractionCibleElectricite',
        'fractionCibleBois',
        'fractionCibleReseauChaleur',
      ])
    })

    it('ne liste que des paramètres du schéma du levier', () => {
      for (const { id, solvableParameters, parametersJsonSchema } of LEVERS_CATALOG)
        for (const parameter of solvableParameters)
          expect(propertyAt(parametersJsonSchema, parameter.split('.')), `${id} ${parameter}`).toBeDefined()
    })
  })

  it('cherche la réduction commune de la sobriété des déchets, et pas les deux champs par mode', () => {
    expect(entryOf('dechets_sobriete').solvableParameters).toEqual(['fractionReduction'])
  })

  it('décrit la sobriété des déchets par deux formes exclusives', () => {
    expect(entryOf('dechets_sobriete').parametersJsonSchema).toMatchObject({
      anyOf: [
        { type: 'object', required: ['fractionReduction'], additionalProperties: false },
        {
          type: 'object',
          required: ['fractionReductionStockage', 'fractionReductionIncineration'],
          additionalProperties: false,
        },
      ],
    })
  })
})
