import { z } from 'zod'
import { territorySchema } from '../application/estimate/shared-schemas.ts'
import { batimentsMachinesAgricolesRequestSchema } from '../levers/batiments-machines-agricoles/index.ts'
import { elevageDurableRequestSchema } from '../levers/elevage-durable/index.ts'
import { fertilisationAzoteeRequestSchema } from '../levers/fertilisation-azotee/index.ts'

const scenarioAgricultureRequestSchema = z.strictObject({
  id: z.literal('scenario_agriculture'),
  territory: territorySchema,
  parameters: z.strictObject({
    fertilisationAzotee: fertilisationAzoteeRequestSchema.shape.parameters.optional(),
    elevageDurable: elevageDurableRequestSchema.shape.parameters.optional(),
    batimentsMachinesAgricoles: batimentsMachinesAgricolesRequestSchema.shape.parameters.optional(),
  }),
})

type ScenarioAgricultureRequestInput = z.input<typeof scenarioAgricultureRequestSchema>

type ScenarioAgricultureRequest = z.output<typeof scenarioAgricultureRequestSchema>

export { scenarioAgricultureRequestSchema }
export type { ScenarioAgricultureRequest, ScenarioAgricultureRequestInput }
