import { uniqBy } from 'es-toolkit'
import { z } from 'zod'
import { getStatus, type LeverId, type Status } from '../domain/lever-registry.ts'
import type { Level } from '../domain/territory.ts'
import { requestSchema } from './parse-request.ts'

type JsonSchema = Readonly<Record<string, unknown>>

type LeverCatalogEntry = {
  readonly id: LeverId
  readonly territoryRequired: boolean
  readonly levels: Readonly<Record<Level, Status>>
  readonly parametersJsonSchema: JsonSchema
  readonly solvableParameters: readonly string[]
}

// Source : choix de conception, non validé : séparateur du chemin d'un paramètre imbriqué, le même que solve
const PATH_SEPARATOR = '.'

// Source : choix de conception, non validé : paramètres que solve ne peut pas chercher, mesurés sur la région 84 ; partsCiblesEffluents réunit quatre parts qui font 100 % ensemble, aucune ne varie seule ; les volailles ont un facteur entérique nul (src/levers/elevage-durable/animal-parameters.ts), leur baisse entérique n'a aucun effet ; anneesHorizon est une durée (0 refusé), fractionFerroviaireTransportsCollectifs est un réglage du territoire, et la réduction baisse quand tonnesKilometresCyclologistique (méthodologie du report modal de marchandises, choix 3), fractionCibleGazNaturel ou fractionCibleFioul augmentent ; fractionReductionStockage et fractionReductionIncineration sont la forme par mode de la sobriété des déchets, qui exclut la valeur commune fractionReduction : seule la valeur commune est cherchée, et un mélange des deux formes est refusé
const UNSOLVABLE_PARAMETERS: ReadonlySet<string> = new Set([
  'anneesHorizon',
  'fractionFerroviaireTransportsCollectifs',
  'tonnesKilometresCyclologistique',
  'fractionCibleGazNaturel',
  'fractionCibleFioul',
  'partsCiblesEffluents',
  'animaux.poulesPondeuses.fractionReductionEmissionsEnteriques',
  'animaux.pouletsDeChair.fractionReductionEmissionsEnteriques',
  'animaux.autresVolailles.fractionReductionEmissionsEnteriques',
  'fractionReductionStockage',
  'fractionReductionIncineration',
])

function toLevelStatuses(lever: LeverId): Readonly<Record<Level, Status>> {
  return {
    region: getStatus({ lever, level: 'region' }),
    departement: getStatus({ lever, level: 'departement' }),
    epci: getStatus({ lever, level: 'epci' }),
  }
}

const jsonSchemaNodeSchema = z
  .looseObject({
    type: z.string().optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
    anyOf: z.array(z.unknown()).optional(),
  })
  .catch({})

function isObjectNode(node: unknown): boolean {
  const { type, anyOf } = jsonSchemaNodeSchema.parse(node)
  return type === 'object' || (anyOf ?? []).some(isObjectNode)
}

function leafPathsOf(node: unknown, ancestors: readonly string[]): readonly (readonly string[])[] {
  const { properties, anyOf } = jsonSchemaNodeSchema.parse(node)
  const ownPaths = Object.entries({ ...properties }).flatMap(([name, child]) => {
    const path = [...ancestors, name]
    return isObjectNode(child) ? leafPathsOf(child, path) : [path]
  })
  const branchPaths = (anyOf ?? []).flatMap((branch) => leafPathsOf(branch, ancestors))
  return uniqBy([...ownPaths, ...branchPaths], (path) => path.join(PATH_SEPARATOR))
}

function solvableParametersOf(parametersJsonSchema: JsonSchema): readonly string[] {
  return leafPathsOf(parametersJsonSchema, [])
    .map((path) => ({ path, text: path.join(PATH_SEPARATOR) }))
    .filter(({ path, text }) => !UNSOLVABLE_PARAMETERS.has(text) && !path.some((name) => UNSOLVABLE_PARAMETERS.has(name)))
    .map(({ text }) => text)
}

// Source : choix de conception, non validé : catalogue des leviers dérivé du registre et des schémas de requête, pour documenter l'API d'un consommateur sans copie à tenir à jour ; les schémas décrivent l'entrée (io: input), sans les bornes que le calcul contrôle
const LEVERS_CATALOG: readonly LeverCatalogEntry[] = requestSchema.options.map((schema) => {
  const parametersJsonSchema = z.toJSONSchema(schema.shape.parameters, {
    io: 'input',
    unrepresentable: 'any',
  })
  return {
    id: schema.shape.id.value,
    territoryRequired: 'territory' in schema.shape,
    levels: toLevelStatuses(schema.shape.id.value),
    parametersJsonSchema,
    solvableParameters: solvableParametersOf(parametersJsonSchema),
  }
})

export { LEVERS_CATALOG }
export type { JsonSchema, LeverCatalogEntry }
