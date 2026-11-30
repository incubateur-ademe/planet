import type { Result } from 'neverthrow'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { estimate as estimateBatimentsMachinesAgricoles } from '../levers/batiments-machines-agricoles/index.ts'
import { estimate as estimateElevageDurable } from '../levers/elevage-durable/index.ts'
import { estimate as estimateFertilisationAzotee } from '../levers/fertilisation-azotee/index.ts'
import type { ScenarioOutcome } from './combination.ts'
import type { ScenarioAgricultureRequest } from './scenario-agriculture-request.ts'
import { requestedLever, sumLevers } from './sum-levers.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

function combineScenarioAgriculture({
  request,
  context,
}: {
  request: ScenarioAgricultureRequest
  context: EstimationContext
}): Result<ScenarioOutcome, EstimationError> {
  const { territory, parameters } = request
  const { level } = territory
  return sumLevers([
    ...requestedLever({
      lever: 'fertilisation_azotee',
      level,
      parameters: parameters.fertilisationAzotee,
      estimate: (input) =>
        estimateFertilisationAzotee(
          {
            id: 'fertilisation_azotee',
            territory: { ...territory, level: input.level },
            parameters: input.parameters,
          },
          context,
        ),
    }),
    ...requestedLever({
      lever: 'elevage_durable',
      level,
      parameters: parameters.elevageDurable,
      estimate: (input) =>
        estimateElevageDurable(
          { id: 'elevage_durable', territory: { ...territory, level: input.level }, parameters: input.parameters },
          context,
        ),
    }),
    ...requestedLever({
      lever: 'batiments_machines_agricoles',
      level,
      parameters: parameters.batimentsMachinesAgricoles,
      estimate: (input) =>
        estimateBatimentsMachinesAgricoles(
          {
            id: 'batiments_machines_agricoles',
            territory: { ...territory, level: input.level },
            parameters: input.parameters,
          },
          context,
        ),
    }),
  ]).map(({ combination, statuses, appliedAssumptions }) => ({
    combination,
    statuses,
    appliedAssumptions,
    scopeLimit: WITHOUT_PROJECTION_LIMIT,
    liftedLimits: [],
    sharedLimits: [],
  }))
}

export { combineScenarioAgriculture }
