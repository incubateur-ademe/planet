import { z } from 'zod'
import {
  fractionSchema,
  relativeChangeSchema,
  territorySchema,
} from '../../application/estimate/shared-schemas.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'

const passengerIncreaseSchema = relativeChangeSchema.refine(
  (increase) => !increase.isNegative(),
  { message: 'doit être positif ou nul, par exemple 0.25 pour 25 % de passagers en plus par véhicule', params: { code: 'out_of_range' } },
)

const transportPersonnesEfficaciteRequestSchema = z.strictObject({
  id: z.literal('transport_personnes_efficacite'),
  territory: territorySchema,
  parameters: z.strictObject({
    fractionApplicationEcoconduiteVoiture: fractionSchema,
    fractionApplicationEcoconduiteBus: fractionSchema,
    augmentationOccupationVoiture: passengerIncreaseSchema,
    augmentationOccupationBus: passengerIncreaseSchema,
    fractionFerroviaireTransportsCollectifs: fractionSchema.optional(),
  }),
})

type TransportPersonnesEfficaciteRequestInput = z.input<
  typeof transportPersonnesEfficaciteRequestSchema
>

type TransportPersonnesEfficaciteRequest = z.output<
  typeof transportPersonnesEfficaciteRequestSchema
> & {
  readonly territory: { readonly level: ComputedLevels<'transport_personnes_efficacite'> }
}

export { transportPersonnesEfficaciteRequestSchema }
export type { TransportPersonnesEfficaciteRequest, TransportPersonnesEfficaciteRequestInput }
