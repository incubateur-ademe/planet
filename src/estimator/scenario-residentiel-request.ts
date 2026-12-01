import { z } from 'zod'
import {
  fractionSchema,
  nonNegativeTonnesCo2ePerYearSchema,
  populationEvolutionSchema,
  surfaceEvolutionSchema,
  territorySchema,
} from '../application/estimate/shared-schemas.ts'
import { electricityDecarbonationSchema, gasDecarbonationSchema } from './electricity-decarbonation-schema.ts'
import { horizonYearSchema } from './horizon-year-schema.ts'
import { residentielChangementSystemeChauffageRequestSchema } from '../levers/residentiel-changement-systeme-chauffage/index.ts'
import { residentielRenovationRequestSchema } from '../levers/residentiel-renovation/index.ts'
import { residentielSobrieteRequestSchema } from '../levers/residentiel-sobriete/index.ts'

const residentielProjectionSchema = z.strictObject({
  evolutionPopulation: populationEvolutionSchema,
  evolutionSurfaceParHabitant: surfaceEvolutionSchema.optional(),
  anneeHorizon: horizonYearSchema,
  decarbonationElectricite: electricityDecarbonationSchema.optional(),
  decarbonationGaz: gasDecarbonationSchema.optional(),
  reductionFacteurChaleur: fractionSchema.optional(),
  effetRebond: fractionSchema.optional(),
  emissionsHorsPerimetre: nonNegativeTonnesCo2ePerYearSchema.optional(),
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
