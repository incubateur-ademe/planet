import { err, ok, type Result } from 'neverthrow'
import { z } from 'zod'
import { match, P } from 'ts-pattern'
import {
  invalidRequest,
  type InvalidRequest,
  type InvalidRequestIssueCode,
} from '../application/estimate/estimation-error.ts'
import { expandUnionIssue, valueAt, type LocatedIssue } from './expand-union-issue.ts'
import { batimentsMachinesAgricolesRequestSchema } from '../levers/batiments-machines-agricoles/index.ts'
import { dechetsModeDeTraitementRequestSchema } from '../levers/dechets-mode-de-traitement/index.ts'
import { dechetsSobrieteRequestSchema } from '../levers/dechets-sobriete/index.ts'
import { elevageDurableRequestSchema } from '../levers/elevage-durable/index.ts'
import { fertilisationAzoteeRequestSchema } from '../levers/fertilisation-azotee/index.ts'
import { haiesRequestSchema } from '../levers/haies/index.ts'
import { occupationDesSolsRequestSchema } from '../levers/occupation-des-sols/index.ts'
import { pratiquesStockantesRequestSchema } from '../levers/pratiques-stockantes/index.ts'
import { produitsBoisRequestSchema } from '../levers/produits-bois/index.ts'
import { reseauxChaleurRequestSchema } from '../levers/reseaux-chaleur/index.ts'
import { residentielChangementSystemeChauffageRequestSchema } from '../levers/residentiel-changement-systeme-chauffage/index.ts'
import { residentielRenovationRequestSchema } from '../levers/residentiel-renovation/index.ts'
import { residentielSobrieteRequestSchema } from '../levers/residentiel-sobriete/index.ts'
import { transportMarchandisesElectrificationRequestSchema } from '../levers/transport-marchandises-electrification/index.ts'
import { transportMarchandisesEfficaciteRequestSchema } from '../levers/transport-marchandises-efficacite/index.ts'
import { transportMarchandisesReportModalRequestSchema } from '../levers/transport-marchandises-report-modal/index.ts'
import { transportMarchandisesSobrieteLogistiqueRequestSchema } from '../levers/transport-marchandises-sobriete-logistique/index.ts'
import { transportPersonnesElectrificationRequestSchema } from '../levers/transport-personnes-electrification/index.ts'
import { transportPersonnesReportModalRequestSchema } from '../levers/transport-personnes-report-modal/index.ts'
import { transportPersonnesSobrieteDeplacementsRequestSchema } from '../levers/transport-personnes-sobriete-deplacements/index.ts'
import { transportPersonnesEfficaciteRequestSchema } from '../levers/transport-personnes-efficacite/index.ts'

z.config(z.locales.fr())

const requestSchema = z.discriminatedUnion('id', [
  batimentsMachinesAgricolesRequestSchema,
  dechetsModeDeTraitementRequestSchema,
  dechetsSobrieteRequestSchema,
  elevageDurableRequestSchema,
  fertilisationAzoteeRequestSchema,
  haiesRequestSchema,
  occupationDesSolsRequestSchema,
  pratiquesStockantesRequestSchema,
  produitsBoisRequestSchema,
  reseauxChaleurRequestSchema,
  residentielChangementSystemeChauffageRequestSchema,
  residentielRenovationRequestSchema,
  residentielSobrieteRequestSchema,
  transportMarchandisesEfficaciteRequestSchema,
  transportMarchandisesElectrificationRequestSchema,
  transportMarchandisesReportModalRequestSchema,
  transportMarchandisesSobrieteLogistiqueRequestSchema,
  transportPersonnesEfficaciteRequestSchema,
  transportPersonnesElectrificationRequestSchema,
  transportPersonnesReportModalRequestSchema,
  transportPersonnesSobrieteDeplacementsRequestSchema,
])

type ParsedRequest = z.output<typeof requestSchema>

function parameterOf({ issue, path }: LocatedIssue): string {
  const unrecognizedKeys = issue.code === 'unrecognized_keys' ? issue.keys : []
  const parameter = [...path.map(String), ...unrecognizedKeys].join('.')
  return parameter === '' ? 'request' : parameter
}

function isObjectUnion(branches: ReadonlyArray<ReadonlyArray<z.core.$ZodIssue>>): boolean {
  return branches.some((branch) =>
    branch.some((nested) => nested.code === 'unrecognized_keys' || nested.path.length > 0),
  )
}

function codeOf({ issue, path }: LocatedIssue, input: unknown): InvalidRequestIssueCode {
  const isMissing = valueAt(input, path) === undefined
  return match(issue)
    .with({ code: 'invalid_type', path: [] }, () => 'not_an_object' as const)
    .with({ code: 'invalid_union', path: ['id'] }, () => 'unknown_lever' as const)
    .with({ code: 'unrecognized_keys' }, () => 'unknown_parameter' as const)
    .with({ code: 'invalid_format' }, () => 'not_a_decimal' as const)
    .with({ code: 'custom', params: { code: 'out_of_range' } }, () => 'out_of_range' as const)
    .with({ code: 'custom', params: { code: 'required' } }, () => 'required' as const)
    .with({ code: 'custom' }, () => 'invalid_combination' as const)
    .with({ code: 'invalid_value' }, () => 'invalid_value' as const)
    .with(
      { code: 'invalid_union', errors: P.when(isObjectUnion) },
      () => 'invalid_combination' as const,
    )
    .with({ code: 'invalid_type' }, { code: 'invalid_union' }, () =>
      isMissing ? ('required' as const) : ('invalid_type' as const),
    )
    .otherwise(() => 'invalid_value' as const)
}

function messageOf({ issue, path }: LocatedIssue, input: unknown): string {
  if (issue.code === 'invalid_type' && path.length === 0) return 'doit être un objet, par exemple { "id": "haies", "parameters": { … } }'
  if (issue.code === 'invalid_union' && path.join('.') === 'id') return 'levier inconnu : les identifiants valides sont ceux de LEVERS_CATALOG, par exemple "haies" ou "scenario_dechets"'
  const isMissing = valueAt(input, path) === undefined
  const isTypeIssue = issue.code === 'invalid_type' || issue.code === 'invalid_union'
  if (isMissing && isTypeIssue) return 'paramètre obligatoire absent de la requête'
  return issue.message
}

function parseWithSchema<S extends z.ZodType>(
  schema: S,
  input: unknown,
): Result<z.output<S>, InvalidRequest> {
  const parsed = schema.safeParse(input)
  if (parsed.success) return ok(parsed.data)
  return err(
    invalidRequest(
      parsed.error.issues
        .flatMap((issue) => expandUnionIssue({ issue, input }))
        .map((located) => ({
          parameter: parameterOf(located),
          code: codeOf(located, input),
          message: messageOf(located, input),
        })),
    ),
  )
}

function parseRequest(input: unknown): Result<ParsedRequest, InvalidRequest> {
  return parseWithSchema(requestSchema, input)
}

export { parseRequest, parseWithSchema, requestSchema }
export type { ParsedRequest }
