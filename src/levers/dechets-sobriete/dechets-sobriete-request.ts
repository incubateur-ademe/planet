import { z } from 'zod'
import { fractionSchema, territorySchema } from '../../application/estimate/shared-schemas.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'

// Source : choix de conception, non validé : message d'erreur des deux formes de la réduction, avec un exemple de chacune
const REDUCTION_FORMS_MESSAGE =
  'Donnez soit une réduction commune, par exemple { "fractionReduction": 0.1 } (10 % des tonnes stockées et incinérées), soit une réduction par mode, par exemple { "fractionReductionStockage": 0.1, "fractionReductionIncineration": 0.2 }. Les deux formes ne se mélangent pas.'

function explainForms(issue: z.core.$ZodRawIssue): string | undefined {
  return issue.code === 'unrecognized_keys' ? REDUCTION_FORMS_MESSAGE : undefined
}

const commonReductionSchema = z
  .strictObject({ fractionReduction: fractionSchema }, { error: explainForms })
  .transform(({ fractionReduction }) => ({
    storage: fractionReduction,
    incineration: fractionReduction,
  }))

const reductionPerModeSchema = z
  .strictObject(
    {
      fractionReductionStockage: fractionSchema,
      fractionReductionIncineration: fractionSchema,
    },
    { error: explainForms },
  )
  .transform(({ fractionReductionStockage, fractionReductionIncineration }) => ({
    storage: fractionReductionStockage,
    incineration: fractionReductionIncineration,
  }))

const dechetsSobrieteRequestSchema = z.strictObject({
  id: z.literal('dechets_sobriete'),
  territory: territorySchema,
  parameters: z.union([commonReductionSchema, reductionPerModeSchema], {
    error: REDUCTION_FORMS_MESSAGE,
  }),
})

type DechetsSobrieteRequestInput = z.input<typeof dechetsSobrieteRequestSchema>

type DechetsSobrieteRequest = z.output<typeof dechetsSobrieteRequestSchema> & {
  readonly territory: { readonly level: ComputedLevels<'dechets_sobriete'> }
}

export { dechetsSobrieteRequestSchema }
export type { DechetsSobrieteRequest, DechetsSobrieteRequestInput }
