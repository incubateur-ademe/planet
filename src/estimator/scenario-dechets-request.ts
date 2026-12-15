import { z } from 'zod'
import { populationProjectionSchema, territorySchema } from '../application/estimate/shared-schemas.ts'
import { horizonYearSchema } from './horizon-year-schema.ts'
import { inventaireADateSchema, isObservatoriesOnEpci, OBSERVATORIES_LEVEL_RULE } from './inventory-at-date.ts'
import { dechetsModeDeTraitementRequestSchema } from '../levers/dechets-mode-de-traitement/index.ts'
import { dechetsSobrieteRequestSchema } from '../levers/dechets-sobriete/index.ts'

const scenarioDechetsRequestSchema = z.strictObject({
  id: z.literal('scenario_dechets'),
  territory: territorySchema,
  parameters: z.strictObject({
    modeDeTraitement: dechetsModeDeTraitementRequestSchema.shape.parameters.optional(),
    sobriete: dechetsSobrieteRequestSchema.shape.parameters.optional(),
    projection: populationProjectionSchema.extend({ anneeHorizon: horizonYearSchema }).optional(),
    inventaireADate: inventaireADateSchema.optional(),
  }),
}).refine(isObservatoriesOnEpci, OBSERVATORIES_LEVEL_RULE)

type ScenarioDechetsRequestInput = z.input<typeof scenarioDechetsRequestSchema>

type ScenarioDechetsRequest = z.output<typeof scenarioDechetsRequestSchema>

export { scenarioDechetsRequestSchema }
export type { ScenarioDechetsRequest, ScenarioDechetsRequestInput }
