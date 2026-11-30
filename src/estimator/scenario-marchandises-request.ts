import { parseBig, toBig } from '../domain/big-number.ts'
import { electricityDecarbonationSchema } from './electricity-decarbonation-schema.ts'
import { z } from 'zod'
import { populationEvolutionSchema, territorySchema } from '../application/estimate/shared-schemas.ts'
import { transportMarchandisesEfficaciteRequestSchema } from '../levers/transport-marchandises-efficacite/index.ts'
import { transportMarchandisesElectrificationRequestSchema } from '../levers/transport-marchandises-electrification/index.ts'
import { transportMarchandisesReportModalRequestSchema } from '../levers/transport-marchandises-report-modal/index.ts'
import { transportMarchandisesSobrieteLogistiqueRequestSchema } from '../levers/transport-marchandises-sobriete-logistique/index.ts'

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports : les consommations du parc sont données de 2023 à 2050
const FIRST_HORIZON_YEAR = 2023

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports : les consommations du parc sont données de 2023 à 2050
const LAST_HORIZON_YEAR = 2050

// Source : choix de conception, non validé : message d'erreur de l'année d'horizon
const HORIZON_YEAR_MESSAGE =
  'doit être une année entière de 2023 à 2050, par exemple 2030 pour la consommation des poids lourds en 2030'

const horizonYearSchema = z
  .union([z.number(), z.string()])
  .transform((input, context) => {
    const isHorizonYear = parseBig(String(input)).match(
      (year) =>
        year.isInteger() &&
        year.isGreaterThanOrEqualTo(FIRST_HORIZON_YEAR) &&
        year.isLessThanOrEqualTo(LAST_HORIZON_YEAR),
      () => false,
    )
    if (isHorizonYear) return toBig(String(input))
    context.addIssue({
      code: 'custom',
      message: HORIZON_YEAR_MESSAGE,
      input,
      params: { code: 'out_of_range' },
    })
    return z.NEVER
  })
  .meta({ description: 'Année de l’horizon de projection, de 2023 à 2050, par exemple 2030' })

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
