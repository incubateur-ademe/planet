import { z } from 'zod'
import { fractionSchema, territorySchema } from '../application/estimate/shared-schemas.ts'
import { toBig } from '../domain/big-number.ts'
import { electricityDecarbonationSchema, gasDecarbonationSchema } from './electricity-decarbonation-schema.ts'
import { horizonYearSchema } from './horizon-year-schema.ts'
import { batimentsMachinesAgricolesRequestSchema } from '../levers/batiments-machines-agricoles/index.ts'
import { elevageDurableRequestSchema } from '../levers/elevage-durable/index.ts'
import { fertilisationAzoteeRequestSchema } from '../levers/fertilisation-azotee/index.ts'

// Source : feuille SG Agriculture du tableur PlanET, ligne 68 : « le pourcentage est compris entre 0 et 5 % et n'est valable qu'à l'horizon de 50 ans » ; hypothèses SNBC
const MAXIMUM_GENETIC_SELECTION = toBig('0.05')

const geneticSelectionSchema = fractionSchema.check(
  z.refine((fraction) => fraction.isLessThanOrEqualTo(MAXIMUM_GENETIC_SELECTION), {
    message: 'doit être entre 0 et 0.05 (5 %), par exemple 0.03 pour 3 %',
    params: { code: 'out_of_range' },
  }),
)

const agricultureProjectionSchema = z.strictObject({
  selectionGenetique: geneticSelectionSchema.optional(),
  anneeHorizon: horizonYearSchema,
  decarbonationElectricite: electricityDecarbonationSchema.optional(),
  decarbonationGaz: gasDecarbonationSchema.optional(),
  reductionFacteurChaleur: fractionSchema.optional(),
})

const scenarioAgricultureRequestSchema = z.strictObject({
  id: z.literal('scenario_agriculture'),
  territory: territorySchema,
  parameters: z.strictObject({
    fertilisationAzotee: fertilisationAzoteeRequestSchema.shape.parameters.optional(),
    elevageDurable: elevageDurableRequestSchema.shape.parameters.optional(),
    batimentsMachinesAgricoles: batimentsMachinesAgricolesRequestSchema.shape.parameters.optional(),
    projection: agricultureProjectionSchema.optional(),
  }),
})

type ScenarioAgricultureRequestInput = z.input<typeof scenarioAgricultureRequestSchema>

type ScenarioAgricultureRequest = z.output<typeof scenarioAgricultureRequestSchema>

export { scenarioAgricultureRequestSchema }
export type { ScenarioAgricultureRequest, ScenarioAgricultureRequestInput }
