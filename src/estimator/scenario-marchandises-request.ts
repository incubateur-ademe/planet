import { horizonYearSchema } from './horizon-year-schema.ts'
import { hasNoEnteredOutOfScope, INVENTORY_OUT_OF_SCOPE_PAIR_RULE, transportInventaireADateSchema, isObservatoriesOnEpci, OBSERVATORIES_LEVEL_RULE } from './inventory-at-date.ts'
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

// Source : feuille Scénario global transport du tableur PlanET, « Identification et variation du hors périmètre » (lignes 244 à 253) : véhicules utilitaires légers, poids lourds et non routier évoluent chacun à leur façon
const outOfScopeByVehicleSchema = z.strictObject({
  vul: nonNegativeTonnesCo2ePerYearSchema,
  poidsLourds: nonNegativeTonnesCo2ePerYearSchema,
  nonRoutier: nonNegativeTonnesCo2ePerYearSchema,
})

// Source : choix de conception, non validé : message d'erreur d'un hors périmètre saisi à la fois en total et par type de véhicule
const OUT_OF_SCOPE_PAIR_MESSAGE =
  'saisissez soit emissionsHorsPerimetre (un total, réparti avec la clé nationale), soit emissionsHorsPerimetreParVehicule, par exemple { vul: 50000, poidsLourds: 20000, nonRoutier: 10000 }'

const marchandisesProjectionSchema = z.strictObject({
  evolutionPopulation: populationEvolutionSchema,
  anneeHorizon: horizonYearSchema,
  decarbonationElectricite: fractionSchema.optional(),
  emissionsHorsPerimetre: nonNegativeTonnesCo2ePerYearSchema.optional(),
  emissionsHorsPerimetreParVehicule: outOfScopeByVehicleSchema.optional(),
}).refine(
  ({ emissionsHorsPerimetre, emissionsHorsPerimetreParVehicule }) =>
    emissionsHorsPerimetre === undefined || emissionsHorsPerimetreParVehicule === undefined,
  { path: ['emissionsHorsPerimetreParVehicule'], message: OUT_OF_SCOPE_PAIR_MESSAGE, params: { code: 'invalid_combination' } },
)

const scenarioMarchandisesRequestSchema = z.strictObject({
  id: z.literal('scenario_marchandises'),
  territory: territorySchema,
  parameters: z.strictObject({
    sobrieteLogistique: transportMarchandisesSobrieteLogistiqueRequestSchema.shape.parameters.optional(),
    reportModal: transportMarchandisesReportModalRequestSchema.shape.parameters.optional(),
    efficacite: transportMarchandisesEfficaciteRequestSchema.shape.parameters.optional(),
    electrification: transportMarchandisesElectrificationRequestSchema.shape.parameters.optional(),
    projection: marchandisesProjectionSchema.optional(),
    inventaireADate: transportInventaireADateSchema.optional(),
  }).refine(hasNoEnteredOutOfScope, INVENTORY_OUT_OF_SCOPE_PAIR_RULE),
}).refine(isObservatoriesOnEpci, OBSERVATORIES_LEVEL_RULE)

type ScenarioMarchandisesRequestInput = z.input<typeof scenarioMarchandisesRequestSchema>

type ScenarioMarchandisesRequest = z.output<typeof scenarioMarchandisesRequestSchema>

export { scenarioMarchandisesRequestSchema }
export type { ScenarioMarchandisesRequest, ScenarioMarchandisesRequestInput }
