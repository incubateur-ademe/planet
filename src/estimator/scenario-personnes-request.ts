import { omit } from 'es-toolkit'
import { z } from 'zod'
import {
  fractionSchema,
  populationEvolutionSchema,
  territorySchema,
} from '../application/estimate/shared-schemas.ts'
import { sum } from '../domain/big-number.ts'
import { electricityDecarbonationSchema } from './electricity-decarbonation-schema.ts'
import { horizonYearSchema } from './horizon-year-schema.ts'
import { transportPersonnesEfficaciteRequestSchema } from '../levers/transport-personnes-efficacite/index.ts'
import { transportPersonnesElectrificationRequestSchema } from '../levers/transport-personnes-electrification/index.ts'
import {
  transportPersonnesReportModalRequestSchema,
  withModalShiftCeiling,
} from '../levers/transport-personnes-report-modal/index.ts'
import { transportPersonnesSobrieteDeplacementsRequestSchema } from '../levers/transport-personnes-sobriete-deplacements/index.ts'

// Source : choix de conception, non validé : la part ferroviaire se saisit une fois pour le scénario, au niveau de parameters, et non dans chaque bloc de levier
const RAIL_SHARE_PARAMETER = 'fractionFerroviaireTransportsCollectifs'

const sobrieteDeplacementsBlockSchema = z.strictObject(
  omit(transportPersonnesSobrieteDeplacementsRequestSchema.shape.parameters.shape, [RAIL_SHARE_PARAMETER]),
)

const reportModalBlockSchema = withModalShiftCeiling(
  z.strictObject(omit(transportPersonnesReportModalRequestSchema.shape.parameters.shape, [RAIL_SHARE_PARAMETER])),
)

const efficaciteBlockSchema = z.strictObject(
  omit(transportPersonnesEfficaciteRequestSchema.shape.parameters.shape, [RAIL_SHARE_PARAMETER]),
)

const electrificationBlockSchema = z.strictObject(
  omit(transportPersonnesElectrificationRequestSchema.shape.parameters.shape, [RAIL_SHARE_PARAMETER]),
)

const commuteFlowSharesSchema = z.strictObject({
  residentsSurPlace: fractionSchema,
  residentsHorsTerritoire: fractionSchema,
  frontaliers: fractionSchema,
})

// Source : choix de conception, non validé : message d'erreur de la répartition des flux domicile-travail dont la somme n'est pas 1
const FLOW_SHARES_SUM_MESSAGE =
  'les trois parts doivent faire exactement 1, par exemple residentsSurPlace 0.4, residentsHorsTerritoire 0.4 et frontaliers 0.2'

// Source : choix de conception, non validé : message d'erreur d'une évolution de l'emploi sans répartition des flux, et inversement
const EMPLOYMENT_PAIR_MESSAGE =
  'evolutionEmplois et repartitionFluxDomicileTravail se renseignent ensemble, par exemple evolutionEmplois: 0.03 et repartitionFluxDomicileTravail: { residentsSurPlace: 0.4, residentsHorsTerritoire: 0.4, frontaliers: 0.2 }'

// Source : choix de conception, non validé : message d'erreur d'une décarbonation saisie sans année d'horizon
const DECARBONATION_WITHOUT_HORIZON_MESSAGE =
  'exige anneeHorizon pour savoir à quelle année l’appliquer, par exemple anneeHorizon: 2030'

const personnesProjectionSchema = z
  .strictObject({
    evolutionPopulation: populationEvolutionSchema,
    evolutionEmplois: populationEvolutionSchema.optional(),
    repartitionFluxDomicileTravail: commuteFlowSharesSchema
      .refine(
        ({ residentsSurPlace, residentsHorsTerritoire, frontaliers }) =>
          sum([residentsSurPlace, residentsHorsTerritoire, frontaliers]).isEqualTo(1),
        { message: FLOW_SHARES_SUM_MESSAGE, params: { code: 'invalid_combination' } },
      )
      .optional(),
    baisseConsommationVoiture: fractionSchema.optional(),
    baisseConsommationTransportsCollectifs: fractionSchema.optional(),
    anneeHorizon: horizonYearSchema.optional(),
    decarbonationElectricite: electricityDecarbonationSchema.optional(),
    baisseFacteurBiocarburants: fractionSchema.optional(),
  })
  .refine(
    ({ evolutionEmplois, repartitionFluxDomicileTravail }) =>
      (evolutionEmplois === undefined) === (repartitionFluxDomicileTravail === undefined),
    { path: ['evolutionEmplois'], message: EMPLOYMENT_PAIR_MESSAGE, params: { code: 'invalid_combination' } },
  )
  .refine(({ anneeHorizon, decarbonationElectricite }) => decarbonationElectricite === undefined || anneeHorizon !== undefined, {
    path: ['decarbonationElectricite'],
    message: DECARBONATION_WITHOUT_HORIZON_MESSAGE,
    params: { code: 'invalid_combination' },
  })

const scenarioPersonnesRequestSchema = z.strictObject({
  id: z.literal('scenario_personnes'),
  territory: territorySchema,
  parameters: z.strictObject({
    fractionFerroviaireTransportsCollectifs: fractionSchema.optional(),
    sobrieteDeplacements: sobrieteDeplacementsBlockSchema.optional(),
    reportModal: reportModalBlockSchema.optional(),
    efficacite: efficaciteBlockSchema.optional(),
    electrification: electrificationBlockSchema.optional(),
    projection: personnesProjectionSchema.optional(),
  }),
})

type ScenarioPersonnesRequestInput = z.input<typeof scenarioPersonnesRequestSchema>

type ScenarioPersonnesRequest = z.output<typeof scenarioPersonnesRequestSchema>

export { scenarioPersonnesRequestSchema }
export type { ScenarioPersonnesRequest, ScenarioPersonnesRequestInput }
