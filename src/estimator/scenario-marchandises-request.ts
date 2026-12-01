import { horizonYearSchema } from './horizon-year-schema.ts'
import { electricityDecarbonationSchema } from './electricity-decarbonation-schema.ts'
import { z } from 'zod'
import { populationEvolutionSchema, territorySchema } from '../application/estimate/shared-schemas.ts'
import { transportMarchandisesEfficaciteRequestSchema } from '../levers/transport-marchandises-efficacite/index.ts'
import { transportMarchandisesElectrificationRequestSchema } from '../levers/transport-marchandises-electrification/index.ts'
import { transportMarchandisesReportModalRequestSchema } from '../levers/transport-marchandises-report-modal/index.ts'
import { transportMarchandisesSobrieteLogistiqueRequestSchema } from '../levers/transport-marchandises-sobriete-logistique/index.ts'

// Source : choix de conception, non validé : message d'erreur de la décarbonation saisie sans année d'horizon
const DECARBONATION_WITHOUT_HORIZON_MESSAGE =
  'exige anneeHorizon pour savoir à quelle année l’appliquer, par exemple anneeHorizon: 2030'

const marchandisesProjectionSchema = z
  .strictObject({
    evolutionPopulation: populationEvolutionSchema,
    anneeHorizon: horizonYearSchema.optional(),
    decarbonationElectricite: electricityDecarbonationSchema.optional(),
  })
  .refine(({ anneeHorizon, decarbonationElectricite }) => decarbonationElectricite === undefined || anneeHorizon !== undefined, {
    path: ['decarbonationElectricite'],
    message: DECARBONATION_WITHOUT_HORIZON_MESSAGE,
    params: { code: 'invalid_combination' },
  })

const scenarioMarchandisesRequestSchema = z.strictObject({
  id: z.literal('scenario_marchandises'),
  territory: territorySchema,
  parameters: z.strictObject({
    sobrieteLogistique: transportMarchandisesSobrieteLogistiqueRequestSchema.shape.parameters.optional(),
    reportModal: transportMarchandisesReportModalRequestSchema.shape.parameters.optional(),
    efficacite: transportMarchandisesEfficaciteRequestSchema.shape.parameters.optional(),
    electrification: transportMarchandisesElectrificationRequestSchema.shape.parameters.optional(),
    projection: marchandisesProjectionSchema.optional(),
  }),
})

type ScenarioMarchandisesRequestInput = z.input<typeof scenarioMarchandisesRequestSchema>

type ScenarioMarchandisesRequest = z.output<typeof scenarioMarchandisesRequestSchema>

export { scenarioMarchandisesRequestSchema }
export type { ScenarioMarchandisesRequest, ScenarioMarchandisesRequestInput }
