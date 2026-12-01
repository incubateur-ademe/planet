import { horizonYearSchema } from './horizon-year-schema.ts'
import { z } from 'zod'
import {
  fractionSchema,
  nonNegativeTonnesCo2ePerYearSchema,
  populationEvolutionSchema,
  territorySchema,
} from '../application/estimate/shared-schemas.ts'
import { transportMarchandisesEfficaciteRequestSchema } from '../levers/transport-marchandises-efficacite/index.ts'
import { transportMarchandisesElectrificationRequestSchema } from '../levers/transport-marchandises-electrification/index.ts'
import { transportMarchandisesReportModalRequestSchema } from '../levers/transport-marchandises-report-modal/index.ts'
import { transportMarchandisesSobrieteLogistiqueRequestSchema } from '../levers/transport-marchandises-sobriete-logistique/index.ts'

const marchandisesProjectionSchema = z.strictObject({
  evolutionPopulation: populationEvolutionSchema,
  anneeHorizon: horizonYearSchema,
  decarbonationElectricite: fractionSchema.optional(),
  baisseConsommationPoidsLourdsThermiques: fractionSchema.optional(),
  baisseConsommationPoidsLourdsElectriques: fractionSchema.optional(),
  hausseIncorporationBiocarburants: fractionSchema.optional(),
  emissionsHorsPerimetre: nonNegativeTonnesCo2ePerYearSchema.optional(),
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
