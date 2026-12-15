import { omit } from 'es-toolkit'
import { z } from 'zod'
import {
  fractionSchema,
  nonNegativeTonnesCo2ePerYearSchema,
  populationEvolutionSchema,
  territorySchema,
} from '../application/estimate/shared-schemas.ts'
import { sum } from '../domain/big-number.ts'
import { horizonYearSchema } from './horizon-year-schema.ts'
import { hasNoEnteredOutOfScope, INVENTORY_OUT_OF_SCOPE_PAIR_RULE, transportInventaireADateSchema, isObservatoriesOnEpci, OBSERVATORIES_LEVEL_RULE } from './inventory-at-date.ts'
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

// Source : feuille Scénario global transport du tableur PlanET, « Identification et variation du hors périmètre » (lignes 244 à 253) : voitures, deux-roues et bus et cars hors du domicile-travail évoluent chacun à leur façon
const outOfScopeByVehicleSchema = z.strictObject({
  voitures: nonNegativeTonnesCo2ePerYearSchema,
  deuxRoues: nonNegativeTonnesCo2ePerYearSchema,
  busCars: nonNegativeTonnesCo2ePerYearSchema,
})

// Source : choix de conception, non validé : message d'erreur d'un hors périmètre saisi à la fois en total et par type de véhicule
const OUT_OF_SCOPE_PAIR_MESSAGE =
  'saisissez soit emissionsHorsPerimetre (un total, réparti avec la clé nationale), soit emissionsHorsPerimetreParVehicule, par exemple { voitures: 90000, deuxRoues: 5000, busCars: 25000 }'

// Source : choix de conception, non validé : message d'erreur d'une évolution de l'emploi sans répartition des flux
const EMPLOYMENT_PAIR_MESSAGE =
  'evolutionEmplois exige repartitionFluxDomicileTravail, par exemple evolutionEmplois: 0.03 et repartitionFluxDomicileTravail: { residentsSurPlace: 0.4, residentsHorsTerritoire: 0.4, frontaliers: 0.2 }'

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
    anneeHorizon: horizonYearSchema,
    decarbonationElectricite: fractionSchema.optional(),
    emissionsHorsPerimetre: nonNegativeTonnesCo2ePerYearSchema.optional(),
    emissionsHorsPerimetreParVehicule: outOfScopeByVehicleSchema.optional(),
  })
  .refine(
    ({ emissionsHorsPerimetre, emissionsHorsPerimetreParVehicule }) =>
      emissionsHorsPerimetre === undefined || emissionsHorsPerimetreParVehicule === undefined,
    {
      path: ['emissionsHorsPerimetreParVehicule'],
      message: OUT_OF_SCOPE_PAIR_MESSAGE,
      params: { code: 'invalid_combination' },
    },
  )
  .refine(
    ({ evolutionEmplois, repartitionFluxDomicileTravail }) =>
      evolutionEmplois === undefined || repartitionFluxDomicileTravail !== undefined,
    { path: ['evolutionEmplois'], message: EMPLOYMENT_PAIR_MESSAGE, params: { code: 'invalid_combination' } },
  )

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
    inventaireADate: transportInventaireADateSchema.optional(),
  }).refine(hasNoEnteredOutOfScope, INVENTORY_OUT_OF_SCOPE_PAIR_RULE),
}).refine(isObservatoriesOnEpci, OBSERVATORIES_LEVEL_RULE)

type ScenarioPersonnesRequestInput = z.input<typeof scenarioPersonnesRequestSchema>

type ScenarioPersonnesRequest = z.output<typeof scenarioPersonnesRequestSchema>

export { scenarioPersonnesRequestSchema }
export type { ScenarioPersonnesRequest, ScenarioPersonnesRequestInput }
