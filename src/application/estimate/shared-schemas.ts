import { z } from 'zod'
import { decimalTextPattern, numberToDecimalText } from '../../domain/big-number.ts'
import { levels, territoryCodeSchema } from '../../domain/territory.ts'
import { parseFraction, parseReductionFraction, quantity } from '../../domain/units.ts'

const decimalInputSchema = z.union([
  z.string().regex(decimalTextPattern, 'doit être un nombre décimal, en texte ou en nombre, par exemple 0.25 ou "0.25"'),
  z.number().transform(numberToDecimalText),
])

const kilometresSchema = decimalInputSchema.transform((text) => quantity<'Kilometres'>(text))

const relativeChangeSchema = decimalInputSchema.transform((text) => quantity<'RelativeChange'>(text))

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.6 et feuille `Scénario global Déchets` : la population future ne peut être négative, soit une évolution d'au moins −1 (−100 %)
const MINIMUM_POPULATION_EVOLUTION = quantity<'RelativeChange'>('-1')

const populationEvolutionSchema = relativeChangeSchema
  .refine((evolution) => evolution.isGreaterThanOrEqualTo(MINIMUM_POPULATION_EVOLUTION), {
    message:
      'doit être au moins égale à -1, par exemple 0.05 pour une hausse de 5 %, -0.05 pour une baisse de 5 %',
    params: { code: 'out_of_range' },
  })
  .meta({
    description:
      'Évolution relative de la population : 0.05 pour une hausse de 5 %, -0.05 pour une baisse de 5 %, au moins -1',
  })

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.2 et feuille `SG Résidentiel` : la surface habitée croise l'évolution de la population et celle des m² par habitant ; une surface par habitant ne peut être négative, soit une évolution d'au moins −1 (−100 %)
const MINIMUM_SURFACE_EVOLUTION = quantity<'RelativeChange'>('-1')

const surfaceEvolutionSchema = relativeChangeSchema
  .refine((evolution) => evolution.isGreaterThanOrEqualTo(MINIMUM_SURFACE_EVOLUTION), {
    message: 'doit être au moins égale à -1, par exemple 0.02 pour 2 % de m² par habitant en plus, -0.05 pour 5 % en moins',
    params: { code: 'out_of_range' },
  })
  .meta({
    description:
      'Évolution relative de la surface par habitant : 0.02 pour 2 % de m² par habitant en plus, -0.05 pour 5 % en moins, au moins -1',
  })

const populationProjectionSchema = z.strictObject({ evolutionPopulation: populationEvolutionSchema })

const fractionSchema =decimalInputSchema.transform((text, context) =>
  parseFraction(text).match(
    (fraction) => fraction,
    () => {
      context.addIssue({
      code: 'custom',
      message: 'doit être entre 0 et 1, par exemple 0.25 pour 25 %',
      input: text,
      params: { code: 'out_of_range' },
    })
      return z.NEVER
    },
  ),
).meta({ description: 'Fraction décimale de 0 à 1, en texte ou en nombre' })

const reductionFractionSchema = decimalInputSchema.transform((text, context) =>
  parseReductionFraction(text).match(
    (reduction) => reduction,
    () => {
      context.addIssue({
      code: 'custom',
      message: 'doit être au plus 1, par exemple 0.25 pour une baisse de 25 %',
      input: text,
      params: { code: 'out_of_range' },
    })
      return z.NEVER
    },
  ),
).meta({ description: 'Réduction décimale au plus égale à 1 ; une valeur négative est une hausse' })

const nonNegativeHectaresSchema = decimalInputSchema.transform((text, context) => {
  const hectares = quantity<'Hectares'>(text)
  if (!hectares.isNegative()) return hectares
  context.addIssue({
      code: 'custom',
      message: 'doit être positif ou nul, par exemple 12.5',
      input: text,
      params: { code: 'out_of_range' },
    })
  return z.NEVER
}).meta({ description: 'Surface en hectares, décimale positive ou nulle' })

const nonNegativeHectaresPerYearSchema = decimalInputSchema.transform((text, context) => {
  const hectaresPerYear = quantity<'HectaresPerYear'>(text)
  if (!hectaresPerYear.isNegative()) return hectaresPerYear
  context.addIssue({
      code: 'custom',
      message: 'doit être positif ou nul, par exemple 12.5',
      input: text,
      params: { code: 'out_of_range' },
    })
  return z.NEVER
}).meta({ description: 'Surface en hectares par an, décimale positive ou nulle' })

const nonNegativeKilometresPerYearSchema = decimalInputSchema.transform((text, context) => {
  const kilometres = quantity<'Kilometres'>(text)
  if (!kilometres.isNegative()) return kilometres
  context.addIssue({
    code: 'custom',
    message: 'doit être positif ou nul, par exemple 12.5',
    input: text,
    params: { code: 'out_of_range' },
  })
  return z.NEVER
}).meta({ description: 'Kilomètres par an, décimal positif ou nul' })

const nonNegativeTonnesCo2ePerYearSchema = decimalInputSchema.transform((text, context) => {
  const tonnes = quantity<'TonnesCo2ePerYear'>(text)
  if (!tonnes.isNegative()) return tonnes
  context.addIssue({
    code: 'custom',
    message: 'doit être positif ou nul, par exemple 1250.5',
    input: text,
    params: { code: 'out_of_range' },
  })
  return z.NEVER
}).meta({ description: 'Tonnes de CO2e par an, décimal positif ou nul' })

const positiveYearsSchema = decimalInputSchema.transform((text, context) => {
  const years = quantity<'Years'>(text)
  if (years.isGreaterThan(0)) return years
  context.addIssue({
      code: 'custom',
      message: 'doit être strictement positif, par exemple 10',
      input: text,
      params: { code: 'out_of_range' },
    })
  return z.NEVER
}).meta({ description: 'Nombre d’années, décimal strictement positif' })

const nonNegativeTonneKilometresSchema = decimalInputSchema.transform((text, context) => {
  const tonneKilometres = quantity<'TonneKilometres'>(text)
  if (!tonneKilometres.isNegative()) return tonneKilometres
  context.addIssue({
      code: 'custom',
      message: 'doit être positif ou nul, par exemple 12.5',
      input: text,
      params: { code: 'out_of_range' },
    })
  return z.NEVER
}).meta({ description: 'Tonnes.kilomètres, décimal positif ou nul' })

const territorySchema = z.strictObject({
  level: z.enum(levels),
  code: territoryCodeSchema,
})

export {
  decimalInputSchema,
  fractionSchema,
  kilometresSchema,
  nonNegativeHectaresPerYearSchema,
  nonNegativeHectaresSchema,
  nonNegativeKilometresPerYearSchema,
  nonNegativeTonneKilometresSchema,
  nonNegativeTonnesCo2ePerYearSchema,
  populationEvolutionSchema,
  populationProjectionSchema,
  positiveYearsSchema,
  reductionFractionSchema,
  relativeChangeSchema,
  surfaceEvolutionSchema,
  territorySchema,
}
