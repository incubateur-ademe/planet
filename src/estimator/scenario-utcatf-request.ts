import { z } from 'zod'
import {
  nonNegativeHectaresPerYearSchema,
  nonNegativeKilometresPerYearSchema,
  nonNegativeTonnesCo2ePerYearSchema,
  positiveYearsSchema,
  territorySchema,
} from '../application/estimate/shared-schemas.ts'
import { parseBig, toBig } from '../domain/big-number.ts'
import { quantity } from '../domain/units.ts'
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
    hectaresDestructionZonesHumidesEviteeParAn: nonNegativeHectaresPerYearSchema.optional(),
    hectaresPrairiesRetourneesParAn: nonNegativeHectaresPerYearSchema.optional(),
    hectaresPrairiesPreserveesParAn: nonNegativeHectaresPerYearSchema.optional(),
    tonnesCo2eNouvellesForetsParAn: nonNegativeTonnesCo2ePerYearSchema.optional(),
    chutePuitsForestierNationaleTonnesCo2eParAn: nonNegativeTonnesCo2ePerYearSchema.optional(),
  })
  .refine(
    ({ anneeHorizon, anneeReference }) => anneeHorizon.isGreaterThanOrEqualTo(anneeReference ?? DEFAULT_REFERENCE_YEAR),
    { path: ['anneeHorizon'], message: HORIZON_BEFORE_REFERENCE_MESSAGE, params: { code: 'invalid_combination' } },
  )

// Source : choix de conception, non validé : message d'erreur d'une durée de l'occupation des sols absente sans projection
const OCCUPATION_YEARS_REQUIRED_MESSAGE =
  'obligatoire sans bloc projection : saisissez anneesHorizon, par exemple anneesHorizon: 6, ou ajoutez projection avec anneeHorizon'

// Source : choix de conception, non validé : message d'erreur d'une durée de l'occupation des sols qui diffère de celle de la projection
function occupationYearsMismatchMessage(expectedYears: string): string {
  return `doit valoir anneeHorizon − anneeReference de la projection, soit ${expectedYears}, par exemple anneesHorizon: ${expectedYears}, ou être omis`
}

const occupationDesSolsBlockSchema = occupationDesSolsRequestSchema.shape.parameters.extend({
  anneesHorizon: positiveYearsSchema.optional(),
})

const utcatfParametersSchema = z
  .strictObject({
    haies: haiesRequestSchema.shape.parameters.optional(),
    occupationDesSols: occupationDesSolsBlockSchema.optional(),
    produitsBois: produitsBoisRequestSchema.shape.parameters.optional(),
    pratiquesStockantes: pratiquesStockantesRequestSchema.shape.parameters.optional(),
    projection: utcatfProjectionSchema.optional(),
  })
  .transform((parameters, context) => {
    const { occupationDesSols, projection } = parameters
    if (occupationDesSols === undefined) return { ...parameters, occupationDesSols: undefined }
    const issuePath = ['occupationDesSols', 'anneesHorizon']
    const derivedYears =
      projection === undefined
        ? undefined
        : quantity<'Years'>(projection.anneeHorizon.minus(projection.anneeReference ?? DEFAULT_REFERENCE_YEAR).toFixed())
    const enteredYears = occupationDesSols.anneesHorizon
    const years = enteredYears ?? derivedYears
    if (years === undefined) {
      context.addIssue({
        code: 'custom',
        message: OCCUPATION_YEARS_REQUIRED_MESSAGE,
        path: issuePath,
        input: occupationDesSols,
        params: { code: 'required' },
      })
      return z.NEVER
    }
    if (derivedYears !== undefined && !years.isEqualTo(derivedYears)) {
      context.addIssue({
        code: 'custom',
        message: occupationYearsMismatchMessage(derivedYears.toFixed()),
        path: issuePath,
        input: occupationDesSols,
        params: { code: 'invalid_combination' },
      })
      return z.NEVER
    }
    return { ...parameters, occupationDesSols: { ...occupationDesSols, anneesHorizon: years } }
  })

const scenarioUtcatfRequestSchema = z.strictObject({
  id: z.literal('scenario_utcatf'),
  territory: territorySchema,
  parameters: utcatfParametersSchema,
})

type ScenarioUtcatfRequestInput = z.input<typeof scenarioUtcatfRequestSchema>

type ScenarioUtcatfRequest = z.output<typeof scenarioUtcatfRequestSchema>

export { DEFAULT_REFERENCE_YEAR, scenarioUtcatfRequestSchema }
export type { ScenarioUtcatfRequest, ScenarioUtcatfRequestInput }
