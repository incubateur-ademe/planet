import { z } from 'zod'
import {
  densificationSchema,
  fractionSchema,
  nonNegativeTonnesCo2ePerYearSchema,
  populationEvolutionSchema,
  territorySchema,
} from '../application/estimate/shared-schemas.ts'
import { horizonYearSchema } from './horizon-year-schema.ts'
import { hasNoEnteredOutOfScope, INVENTORY_OUT_OF_SCOPE_PAIR_RULE, inventaireADateSchema, isObservatoriesOnEpci, OBSERVATORIES_LEVEL_RULE } from './inventory-at-date.ts'
import { residentielChangementSystemeChauffageRequestSchema } from '../levers/residentiel-changement-systeme-chauffage/index.ts'
import { residentielRenovationRequestSchema } from '../levers/residentiel-renovation/index.ts'
import { residentielSobrieteRequestSchema } from '../levers/residentiel-sobriete/index.ts'

const residentielProjectionSchema = z.strictObject({
  evolutionPopulation: populationEvolutionSchema,
  densificationResidents: densificationSchema.optional(),
  densificationNouveauxArrivants: densificationSchema.optional(),
  anneeHorizon: horizonYearSchema,
  decarbonationElectricite: fractionSchema.optional(),
  reductionFacteurChaleur: fractionSchema.optional(),
  effetRebond: fractionSchema.optional(),
  emissionsHorsPerimetre: nonNegativeTonnesCo2ePerYearSchema.optional(),
})

const scenarioResidentielRequestSchema = z.strictObject({
  id: z.literal('scenario_residentiel'),
  territory: territorySchema,
  parameters: z.strictObject({
    renovation: residentielRenovationRequestSchema.shape.parameters.optional(),
    changementSystemeChauffage: residentielChangementSystemeChauffageRequestSchema.shape.parameters.optional(),
    sobriete: residentielSobrieteRequestSchema.shape.parameters.optional(),
    projection: residentielProjectionSchema.optional(),
    inventaireADate: inventaireADateSchema.optional(),
  }).refine(hasNoEnteredOutOfScope, INVENTORY_OUT_OF_SCOPE_PAIR_RULE),
}).refine(isObservatoriesOnEpci, OBSERVATORIES_LEVEL_RULE)

type ScenarioResidentielRequestInput = z.input<typeof scenarioResidentielRequestSchema>

type ScenarioResidentielRequest = z.output<typeof scenarioResidentielRequestSchema>

export { scenarioResidentielRequestSchema }
export type { ScenarioResidentielRequest, ScenarioResidentielRequestInput }
