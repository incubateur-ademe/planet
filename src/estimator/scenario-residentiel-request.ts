import { z } from 'zod'
import { populationEvolutionSchema, surfaceEvolutionSchema, territorySchema } from '../application/estimate/shared-schemas.ts'
import { residentielChangementSystemeChauffageRequestSchema } from '../levers/residentiel-changement-systeme-chauffage/index.ts'
import { residentielRenovationRequestSchema } from '../levers/residentiel-renovation/index.ts'
import { residentielSobrieteRequestSchema } from '../levers/residentiel-sobriete/index.ts'

const residentielProjectionSchema = z.strictObject({
  evolutionPopulation: populationEvolutionSchema,
  evolutionSurfaceParHabitant: surfaceEvolutionSchema.optional(),
})

const scenarioResidentielRequestSchema = z.strictObject({
  id: z.literal('scenario_residentiel'),
  territory: territorySchema,
  parameters: z.strictObject({
    renovation: residentielRenovationRequestSchema.shape.parameters.optional(),
    changementSystemeChauffage: residentielChangementSystemeChauffageRequestSchema.shape.parameters.optional(),
    sobriete: residentielSobrieteRequestSchema.shape.parameters.optional(),
    projection: residentielProjectionSchema.optional(),
  }),
})

type ScenarioResidentielRequestInput = z.input<typeof scenarioResidentielRequestSchema>

type ScenarioResidentielRequest = z.output<typeof scenarioResidentielRequestSchema>

export { scenarioResidentielRequestSchema }
export type { ScenarioResidentielRequest, ScenarioResidentielRequestInput }
