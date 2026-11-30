import { z } from 'zod'
import { fractionSchema, territorySchema } from '../../application/estimate/shared-schemas.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'
import { quantity, type Fraction } from '../../domain/units.ts'

// Source : ParametreDeterminants, lignes « % VP vers TC » et « % VP vers actif » : « Le report modal total doit être inférieur à 100% »
const TOTAL_MODAL_SHIFT_CEILING: Fraction = quantity<'Fraction'>('1')

type ModalShiftParameters = {
  readonly fractionVoitureVersTransportsCollectifs: Fraction
  readonly fractionVoitureVersModesActifs: Fraction
}

function withModalShiftCeiling<S extends z.ZodType<ModalShiftParameters>>(schema: S): S {
  return schema.refine(
    ({ fractionVoitureVersTransportsCollectifs, fractionVoitureVersModesActifs }) => {
      const totalModalShift = fractionVoitureVersTransportsCollectifs.plus(fractionVoitureVersModesActifs)
      return totalModalShift.isLessThanOrEqualTo(TOTAL_MODAL_SHIFT_CEILING)
    },
    {
      path: ['fractionVoitureVersModesActifs'],
      message: 'la somme avec fractionVoitureVersTransportsCollectifs doit être au plus 1, par exemple 0.1 et 0.05',
      when: ({ issues }) => issues.length === 0,
    },
  )
}

const transportPersonnesReportModalRequestSchema = z.strictObject({
  id: z.literal('transport_personnes_report_modal'),
  territory: territorySchema,
  parameters: withModalShiftCeiling(
    z.strictObject({
      fractionVoitureVersTransportsCollectifs: fractionSchema,
      fractionVoitureVersModesActifs: fractionSchema,
      fractionTransportsCollectifsVersModesActifs: fractionSchema,
      fractionFerroviaireTransportsCollectifs: fractionSchema.optional(),
    }),
  ),
})

type TransportPersonnesReportModalRequestInput = z.input<
  typeof transportPersonnesReportModalRequestSchema
>

type TransportPersonnesReportModalRequest = z.output<
  typeof transportPersonnesReportModalRequestSchema
> & {
  readonly territory: { readonly level: ComputedLevels<'transport_personnes_report_modal'> }
}

export { transportPersonnesReportModalRequestSchema, withModalShiftCeiling }
export type { TransportPersonnesReportModalRequest, TransportPersonnesReportModalRequestInput }
