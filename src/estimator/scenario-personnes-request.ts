import { omit } from 'es-toolkit'
import { z } from 'zod'
import { fractionSchema, populationProjectionSchema, territorySchema } from '../application/estimate/shared-schemas.ts'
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

const scenarioPersonnesRequestSchema = z.strictObject({
  id: z.literal('scenario_personnes'),
  territory: territorySchema,
  parameters: z.strictObject({
    fractionFerroviaireTransportsCollectifs: fractionSchema.optional(),
    sobrieteDeplacements: sobrieteDeplacementsBlockSchema.optional(),
    reportModal: reportModalBlockSchema.optional(),
    efficacite: efficaciteBlockSchema.optional(),
    electrification: electrificationBlockSchema.optional(),
    projection: populationProjectionSchema.optional(),
  }),
})

type ScenarioPersonnesRequestInput = z.input<typeof scenarioPersonnesRequestSchema>

type ScenarioPersonnesRequest = z.output<typeof scenarioPersonnesRequestSchema>

export { scenarioPersonnesRequestSchema }
export type { ScenarioPersonnesRequest, ScenarioPersonnesRequestInput }
