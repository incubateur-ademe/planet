import { z } from 'zod'
import { territorySchema } from '../application/estimate/shared-schemas.ts'
import { haiesRequestSchema } from '../levers/haies/index.ts'
import { occupationDesSolsRequestSchema } from '../levers/occupation-des-sols/index.ts'
import { pratiquesStockantesRequestSchema } from '../levers/pratiques-stockantes/index.ts'
import { produitsBoisRequestSchema } from '../levers/produits-bois/index.ts'

const scenarioUtcatfRequestSchema = z.strictObject({
  id: z.literal('scenario_utcatf'),
  territory: territorySchema,
  parameters: z.strictObject({
    haies: haiesRequestSchema.shape.parameters.optional(),
    occupationDesSols: occupationDesSolsRequestSchema.shape.parameters.optional(),
    produitsBois: produitsBoisRequestSchema.shape.parameters.optional(),
    pratiquesStockantes: pratiquesStockantesRequestSchema.shape.parameters.optional(),
  }),
})

type ScenarioUtcatfRequestInput = z.input<typeof scenarioUtcatfRequestSchema>

type ScenarioUtcatfRequest = z.output<typeof scenarioUtcatfRequestSchema>

export { scenarioUtcatfRequestSchema }
export type { ScenarioUtcatfRequest, ScenarioUtcatfRequestInput }
