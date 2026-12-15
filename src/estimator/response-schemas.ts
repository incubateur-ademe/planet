import { z } from 'zod'
import { decimalTextPattern } from '../domain/big-number.ts'
import { ESTIMATE_STATUSES } from '../domain/lever-registry.ts'
import { PROJECTION_EVOLUTIONS } from './combination.ts'
import { requestSchema } from './parse-request.ts'

const decimalTextSchema = z.string().regex(decimalTextPattern).meta({
  description: 'Texte décimal, sans notation scientifique',
})

const appliedAssumptionSchema = z.strictObject({
  value: z.string(),
  source: z.string(),
  limit: z.string(),
})

const leverLimitSchema = z.strictObject({
  limit: z.string(),
  effect: z.string(),
})

const datasetProvenanceSchema = z.strictObject({
  dataset: z.string(),
  source: z.string(),
  vintage: z.string(),
  retrievedOn: z.string(),
})

const estimateResponseSchema = z.strictObject({
  reduction: decimalTextSchema.meta({
    description: 'tCO2e évitées par an, texte décimal arrondi à deux décimales',
  }),
  appliedAssumptions: z.record(z.string(), appliedAssumptionSchema),
  status: z.enum(ESTIMATE_STATUSES),
  limits: z.array(leverLimitSchema),
  datasets: z.array(datasetProvenanceSchema),
})

const solutionSchema = z.strictObject({
  solveFor: z.string(),
  value: decimalTextSchema.meta({ description: 'Valeur du paramètre cherché, texte décimal' }),
  estimate: estimateResponseSchema,
})

const combinationStepSchema = z.strictObject({
  lever: z.enum(requestSchema.options.map(({ shape }) => shape.id.value)),
  reduction: decimalTextSchema,
  cumulativeReduction: decimalTextSchema,
})

const projectionStepSchema = z.strictObject({
  evolution: z.enum(PROJECTION_EVOLUTIONS),
  reduction: decimalTextSchema.meta({ description: 'tCO2e par an, positive quand les émissions baissent' }),
  cumulativeReduction: decimalTextSchema,
})

const populationProjectionSchema = z.strictObject({
  horizonYear: decimalTextSchema.exactOptional(),
  populationFactor: decimalTextSchema,
  habitedSurfaceFactor: decimalTextSchema.exactOptional(),
  projectedEmissions: decimalTextSchema,
  projectedOutOfScopeEmissions: decimalTextSchema.exactOptional(),
  projectedTotalEmissions: decimalTextSchema.exactOptional(),
  netReduction: decimalTextSchema,
  steps: z.array(projectionStepSchema).readonly().exactOptional(),
})

const structuralEvolutionSchema = z.strictObject({
  referenceYear: decimalTextSchema,
  horizonYear: decimalTextSchema,
  emissions: z.strictObject({
    hedgeRemoval: decimalTextSchema,
    artificialisation: decimalTextSchema,
    artificialisationAvoided: decimalTextSchema,
    wetlandDestruction: decimalTextSchema,
    grasslandConversion: decimalTextSchema,
    grasslandPreservation: decimalTextSchema,
    forestSinkDecline: decimalTextSchema,
  }),
  netEmissions: decimalTextSchema,
  netBalance: decimalTextSchema,
  steps: z.array(projectionStepSchema).readonly(),
})

const agricultureEvolutionSchema = z.strictObject({
  horizonYear: decimalTextSchema,
  remainingEntericEmissions: decimalTextSchema.exactOptional(),
  geneticSelectionReduction: decimalTextSchema.exactOptional(),
  electricityDecarbonationReduction: decimalTextSchema.exactOptional(),
  gasDecarbonationReduction: decimalTextSchema.exactOptional(),
  heatDecarbonationReduction: decimalTextSchema.exactOptional(),
  steps: z.array(projectionStepSchema).readonly(),
  totalReduction: decimalTextSchema,
})

const inventoryAtDateSchema = z.strictObject({
  source: z
    .enum(['saisie', 'citepa', 'observatoires'])
    .meta({ description: 'Source de l’inventaire lu : saisie, inventaire territorialisé du CITEPA ou bouquet des observatoires régionaux' }),
  year: decimalTextSchema.exactOptional().meta({ description: 'Année de l’inventaire lu, absente pour une valeur saisie' }),
  fallback: z
    .literal(true)
    .exactOptional()
    .meta({ description: 'Présent quand le bouquet des observatoires, demandé, ne publie pas le secteur pour l’EPCI : la valeur vient du CITEPA' }),
  emissions: decimalTextSchema.meta({ description: 'Inventaire à date saisi, tCO2e par an : la première colonne du graphique' }),
  notInInventoryEmissions: decimalTextSchema.exactOptional().meta({
    description:
      'Émissions comptées par les leviers mais absentes du secteur de l’inventaire, tCO2e par an : l’électricité et la chaleur des réseaux du résidentiel avec le CITEPA, qui les range dans son secteur Energie',
  }),
  outOfScopeEmissions: decimalTextSchema.exactOptional().meta({
    description:
      'Hors périmètre : emissions moins (leverScopeEmissions moins notInInventoryEmissions), négatif possible ; absent pour l’agriculture et l’UTCATF, sans leverScopeEmissions',
  }),
  emissionsAfterLevers: decimalTextSchema.exactOptional().meta({
    description:
      'Agriculture et UTCATF : inventaire moins la somme des réductions des leviers, la dernière colonne du graphique à date',
  }),
})

const combinationEstimateSchema = z.strictObject({
  reduction: decimalTextSchema.meta({ description: 'tCO2e évitées par an par les leviers du scénario, texte décimal' }),
  leverScopeEmissions: decimalTextSchema.exactOptional().meta({
    description:
      'Émissions à date du périmètre des leviers, avant tout levier, tCO2e par an : la part de l’inventaire que les leviers calculent ; absentes pour l’agriculture et l’UTCATF',
  }),
  inventoryAtDate: inventoryAtDateSchema.exactOptional(),
  steps: z.array(combinationStepSchema).readonly(),
  projection: populationProjectionSchema.exactOptional(),
  structuralEvolution: structuralEvolutionSchema.exactOptional(),
  agricultureEvolution: agricultureEvolutionSchema.exactOptional(),
  appliedAssumptions: z.record(z.string(), appliedAssumptionSchema),
  status: z.enum(ESTIMATE_STATUSES),
  limits: z.array(leverLimitSchema).readonly(),
  datasets: z.array(datasetProvenanceSchema).readonly(),
})

export { combinationEstimateSchema, estimateResponseSchema, solutionSchema }
