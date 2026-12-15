import { z } from 'zod'
import { fractionSchema, territorySchema } from '../../application/estimate/shared-schemas.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'

// Source : choix de conception, non validé : message d'erreur d'un pourcentage par type sans aucun type
const EMPTY_BY_TYPE_MESSAGE =
  'saisissez au moins un type, par exemple fractionParcRenoveParType: { collectifSocial: 0.4 } ; un type absent n’est pas rénové'

// Source : choix de conception, non validé : message d'erreur des deux formes du pourcentage saisies ensemble
const BOTH_FORMS_MESSAGE =
  'saisissez soit fractionParcRenove (tout le parc), soit fractionParcRenoveParType, par exemple { individuel: 0.2, collectifPrive: 0.1, collectifSocial: 0.4 }'

// Source : choix de conception, non validé : message d'erreur d'une requête sans pourcentage de parc rénové
const NO_FORM_MESSAGE =
  'saisissez fractionParcRenove, par exemple 0.2, ou fractionParcRenoveParType, par exemple { collectifSocial: 0.4 }'

// Source : documentation fonctionnelle PlanET (juin 2026), 7.2.2.2 : le pourcentage du parc rénové « peut également être défini spécifiquement pour chaque typologie de logement » ; 7.2.1.1 : collectif privé, collectif social, maison
const renovatedParcByTypeSchema = z
  .strictObject({
    individuel: fractionSchema.optional(),
    collectifPrive: fractionSchema.optional(),
    collectifSocial: fractionSchema.optional(),
  })
  .refine((byType) => Object.values(byType).some((fraction) => fraction !== undefined), {
    message: EMPTY_BY_TYPE_MESSAGE,
    params: { code: 'invalid_combination' },
  })

const residentielRenovationParametersSchema = z
  .strictObject({
    fractionParcRenove: fractionSchema.optional(),
    fractionParcRenoveParType: renovatedParcByTypeSchema.optional(),
  })
  .refine(
    ({ fractionParcRenove, fractionParcRenoveParType }) =>
      fractionParcRenove === undefined || fractionParcRenoveParType === undefined,
    { path: ['fractionParcRenoveParType'], message: BOTH_FORMS_MESSAGE, params: { code: 'invalid_combination' } },
  )
  .refine(
    ({ fractionParcRenove, fractionParcRenoveParType }) =>
      fractionParcRenove !== undefined || fractionParcRenoveParType !== undefined,
    { path: ['fractionParcRenove'], message: NO_FORM_MESSAGE, params: { code: 'invalid_combination' } },
  )

const residentielRenovationRequestSchema = z.strictObject({
  id: z.literal('residentiel_renovation'),
  territory: territorySchema,
  parameters: residentielRenovationParametersSchema,
})

type ResidentielRenovationRequestInput = z.input<typeof residentielRenovationRequestSchema>

type ResidentielRenovationRequest = z.output<typeof residentielRenovationRequestSchema> & {
  readonly territory: { readonly level: ComputedLevels<'residentiel_renovation'> }
}

type ResidentielRenovationParameters = z.output<typeof residentielRenovationParametersSchema>

export { residentielRenovationRequestSchema }
export type { ResidentielRenovationParameters, ResidentielRenovationRequest, ResidentielRenovationRequestInput }
