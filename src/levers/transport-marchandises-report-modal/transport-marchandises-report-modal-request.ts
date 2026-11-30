import { z } from 'zod'
import {
  fractionSchema,
  nonNegativeTonneKilometresSchema,
  territorySchema,
} from '../../application/estimate/shared-schemas.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'
import { quantity, type Fraction } from '../../domain/units.ts'

// Source : choix de conception, non validé : le tableur ne borne pas la somme des reports de marchandises (ParametreDeterminants!H24:H25 vides) alors qu'il la borne à moins de 100 % pour les personnes (H34:H35)
const TOTAL_FREIGHT_SHIFT_CEILING: Fraction = quantity<'Fraction'>('1')

const transportMarchandisesReportModalRequestSchema = z.strictObject({
  id: z.literal('transport_marchandises_report_modal'),
  territory: territorySchema,
  parameters: z
    .strictObject({
      fractionRouteVersFerroviaire: fractionSchema,
      fractionRouteVersFluvial: fractionSchema,
      tonnesKilometresCyclologistique: nonNegativeTonneKilometresSchema.optional(),
    })
    .refine(
      ({ fractionRouteVersFerroviaire, fractionRouteVersFluvial }) => {
        const totalShift = fractionRouteVersFerroviaire.plus(fractionRouteVersFluvial)
        return totalShift.isLessThanOrEqualTo(TOTAL_FREIGHT_SHIFT_CEILING)
      },
      {
        path: ['fractionRouteVersFluvial'],
        message: 'la somme avec fractionRouteVersFerroviaire doit être au plus 1, par exemple 0.1 et 0.05',
        when: ({ issues }) => issues.length === 0,
      },
    ),
})

type TransportMarchandisesReportModalRequestInput = z.input<
  typeof transportMarchandisesReportModalRequestSchema
>

type TransportMarchandisesReportModalRequest = z.output<
  typeof transportMarchandisesReportModalRequestSchema
> & {
  readonly territory: {
    readonly level: ComputedLevels<'transport_marchandises_report_modal'>
  }
}

export { transportMarchandisesReportModalRequestSchema }
export type {
  TransportMarchandisesReportModalRequest,
  TransportMarchandisesReportModalRequestInput,
}
