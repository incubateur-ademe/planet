import { z } from 'zod'
import {
  nonNegativeHectaresPerYearSchema,
  nonNegativeKilometresPerYearSchema,
  nonNegativeTonnesCo2ePerYearSchema,
  territorySchema,
} from '../application/estimate/shared-schemas.ts'
import { parseBig, toBig } from '../domain/big-number.ts'
import { haiesRequestSchema } from '../levers/haies/index.ts'
import { occupationDesSolsRequestSchema } from '../levers/occupation-des-sols/index.ts'
import { pratiquesStockantesRequestSchema } from '../levers/pratiques-stockantes/index.ts'
import { produitsBoisRequestSchema } from '../levers/produits-bois/index.ts'

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille UTCATF : le puits forestier est donné de 2024 à 2050
const FIRST_EVOLUTION_YEAR = 2024

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille UTCATF : le puits forestier est donné de 2024 à 2050
const LAST_EVOLUTION_YEAR = 2050

// Source : documentation fonctionnelle PlanET (juin 2026), 8.1.6 : année de référence et horizon, par exemple 2030 et 2050
const EVOLUTION_YEAR_MESSAGE =
  'doit être une année entière de 2024 à 2050, par exemple 2024 pour la référence et 2030 pour l’horizon'

const evolutionYearSchema = z
  .union([z.number(), z.string()])
  .transform((input, context) => {
    const isEvolutionYear = parseBig(String(input)).match(
      (year) =>
        year.isInteger() &&
        year.isGreaterThanOrEqualTo(FIRST_EVOLUTION_YEAR) &&
        year.isLessThanOrEqualTo(LAST_EVOLUTION_YEAR),
      () => false,
    )
    if (isEvolutionYear) return toBig(String(input))
    context.addIssue({
      code: 'custom',
      message: EVOLUTION_YEAR_MESSAGE,
      input,
      params: { code: 'out_of_range' },
    })
    return z.NEVER
  })
  .meta({ description: 'Année de 2024 à 2050, par exemple 2030' })

// Source : choix de conception, non validé : l'année de référence des évolutions structurelles est 2024, premier point du puits forestier de la SNBC3
const DEFAULT_REFERENCE_YEAR = toBig('2024')

// Source : choix de conception, non validé : message d'erreur d'un horizon antérieur à la référence
const HORIZON_BEFORE_REFERENCE_MESSAGE =
  'doit être postérieur ou égal à anneeReference, par exemple anneeReference: 2024 et anneeHorizon: 2030'

const utcatfProjectionSchema = z
  .strictObject({
    anneeHorizon: evolutionYearSchema,
    anneeReference: evolutionYearSchema.optional(),
    kilometresHaiesArrachesParAn: nonNegativeKilometresPerYearSchema.optional(),
    hectaresArtificialisesParAn: nonNegativeHectaresPerYearSchema.optional(),
    hectaresArtificialisationEviteeParAn: nonNegativeHectaresPerYearSchema.optional(),
    hectaresZonesHumidesDetruitesParAn: nonNegativeHectaresPerYearSchema.optional(),
    hectaresPrairiesRetourneesParAn: nonNegativeHectaresPerYearSchema.optional(),
    hectaresPrairiesPreserveesParAn: nonNegativeHectaresPerYearSchema.optional(),
    tonnesCo2eNouvellesForetsParAn: nonNegativeTonnesCo2ePerYearSchema.optional(),
  })
  .refine(
    ({ anneeHorizon, anneeReference }) => anneeHorizon.isGreaterThanOrEqualTo(anneeReference ?? DEFAULT_REFERENCE_YEAR),
    { path: ['anneeHorizon'], message: HORIZON_BEFORE_REFERENCE_MESSAGE, params: { code: 'invalid_combination' } },
  )

const scenarioUtcatfRequestSchema = z.strictObject({
  id: z.literal('scenario_utcatf'),
  territory: territorySchema,
  parameters: z.strictObject({
    haies: haiesRequestSchema.shape.parameters.optional(),
    occupationDesSols: occupationDesSolsRequestSchema.shape.parameters.optional(),
    produitsBois: produitsBoisRequestSchema.shape.parameters.optional(),
    pratiquesStockantes: pratiquesStockantesRequestSchema.shape.parameters.optional(),
    projection: utcatfProjectionSchema.optional(),
  }),
})

type ScenarioUtcatfRequestInput = z.input<typeof scenarioUtcatfRequestSchema>

type ScenarioUtcatfRequest = z.output<typeof scenarioUtcatfRequestSchema>

export { DEFAULT_REFERENCE_YEAR, scenarioUtcatfRequestSchema }
export type { ScenarioUtcatfRequest, ScenarioUtcatfRequestInput }
