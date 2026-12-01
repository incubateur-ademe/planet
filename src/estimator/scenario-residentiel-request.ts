import { z } from 'zod'
import {
  fractionSchema,
  populationEvolutionSchema,
  surfaceEvolutionSchema,
  territorySchema,
} from '../application/estimate/shared-schemas.ts'
import { electricityDecarbonationSchema, gasDecarbonationSchema } from './electricity-decarbonation-schema.ts'
import { horizonYearSchema } from './horizon-year-schema.ts'
import { residentielChangementSystemeChauffageRequestSchema } from '../levers/residentiel-changement-systeme-chauffage/index.ts'
import { residentielRenovationRequestSchema } from '../levers/residentiel-renovation/index.ts'
import { residentielSobrieteRequestSchema } from '../levers/residentiel-sobriete/index.ts'

// Source : choix de conception, non validé : message d'erreur d'une décarbonation saisie sans année d'horizon
const DECARBONATION_WITHOUT_HORIZON_MESSAGE =
  'exige anneeHorizon pour savoir à quelle année l’appliquer, par exemple anneeHorizon: 2030'

const residentielProjectionSchema = z
  .strictObject({
    evolutionPopulation: populationEvolutionSchema,
    evolutionSurfaceParHabitant: surfaceEvolutionSchema.optional(),
    anneeHorizon: horizonYearSchema.optional(),
    decarbonationElectricite: electricityDecarbonationSchema.optional(),
    decarbonationGaz: gasDecarbonationSchema.optional(),
    reductionFacteurChaleur: fractionSchema.optional(),
    effetRebond: fractionSchema.optional(),
  })
  .refine(({ anneeHorizon, decarbonationElectricite }) => decarbonationElectricite === undefined || anneeHorizon !== undefined, {
    path: ['decarbonationElectricite'],
    message: DECARBONATION_WITHOUT_HORIZON_MESSAGE,
    params: { code: 'invalid_combination' },
  })
  .refine(({ anneeHorizon, decarbonationGaz }) => decarbonationGaz === undefined || anneeHorizon !== undefined, {
    path: ['decarbonationGaz'],
    message: DECARBONATION_WITHOUT_HORIZON_MESSAGE,
    params: { code: 'invalid_combination' },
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
