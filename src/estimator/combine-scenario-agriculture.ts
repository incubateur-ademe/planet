import { ok, type Result } from 'neverthrow'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { estimate as estimateBatimentsMachinesAgricoles } from '../levers/batiments-machines-agricoles/index.ts'
import { estimate as estimateElevageDurable } from '../levers/elevage-durable/index.ts'
import { estimate as estimateFertilisationAzotee } from '../levers/fertilisation-azotee/index.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'
import { toBig } from '../domain/big-number.ts'
import type { ScenarioOutcome } from './combination.ts'
import { combineAgricultureEvolution } from './combine-agriculture-evolution.ts'
import type { ScenarioAgricultureRequest } from './scenario-agriculture-request.ts'
import { requestedLever, sumLevers } from './sum-levers.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

// Source : feuille SG Agriculture du tableur PlanET, bloc « Evolution structurelle » : sélection génétique, mix électrique, mix gazier et réseaux de chaleur ; documentation fonctionnelle PlanET (juin 2026), 8.2.1 : « PlanET propose de ne pas modéliser ces influences », qui sont saisies ici par la collectivité
const AGRICULTURE_EVOLUTION_LIMIT: LeverLimit = {
  limit: 'Évolutions structurelles saisies, sans série nationale',
  effect:
    'Les évolutions de la sélection génétique, du mix électrique, du mix gazier et des réseaux de chaleur sont celles saisies par la collectivité et appliquées aux émissions restantes après les leviers ; celles qui ne sont pas saisies ne sont pas calculées, et aucune série nationale par défaut n’est utilisée',
}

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
  ]).andThen(({ combination, statuses, appliedAssumptions }) => {
    const { projection } = parameters
    if (projection === undefined) {
      return ok<ScenarioOutcome, EstimationError>({
        combination,
        statuses,
        appliedAssumptions,
        scopeLimit: WITHOUT_PROJECTION_LIMIT,
        liftedLimits: [],
        sharedLimits: [],
      })
    }
    return combineAgricultureEvolution({
      territory,
      parameters,
      projection,
      reduction: toBig(combination.reduction),
      context,
    }).map(({ evolution, appliedAssumptions: evolutionAssumptions }) => ({
      combination: { ...combination, agricultureEvolution: evolution },
      statuses,
      appliedAssumptions: { ...appliedAssumptions, ...evolutionAssumptions },
      scopeLimit: AGRICULTURE_EVOLUTION_LIMIT,
      liftedLimits: [],
      sharedLimits: [],
    }))
  })
}

export { combineScenarioAgriculture }
