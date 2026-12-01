import { ok, type Result } from 'neverthrow'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { estimate as estimateBatimentsMachinesAgricoles } from '../levers/batiments-machines-agricoles/index.ts'
import { estimate as estimateElevageDurable } from '../levers/elevage-durable/index.ts'
import { estimate as estimateFertilisationAzotee } from '../levers/fertilisation-azotee/index.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'
import { toBig } from '../domain/big-number.ts'
import type { ScenarioOutcome } from './combination.ts'
import { combineGeneticSelection } from './combine-genetic-selection.ts'
import type { ScenarioAgricultureRequest } from './scenario-agriculture-request.ts'
import { requestedLever, sumLevers } from './sum-levers.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

// Source : feuille SG Agriculture du tableur PlanET, bloc « Sélection génétique » : le facteur d'émission du méthane de fermentation baisse d'un pourcentage saisi de 0 à 5 %, valable à l'horizon de 50 ans ; seule l'évolution structurelle de la sélection génétique est calculée, celles du mix électrique, du mix gazier et des réseaux de chaleur ne le sont pas
const GENETIC_SELECTION_LIMIT: LeverLimit = {
  limit: 'Sélection génétique saisie, sans évolution des mix énergétiques',
  effect:
    'La sélection génétique réduit les émissions de fermentation entérique restantes après les leviers du pourcentage saisi ; les évolutions du mix électrique, du mix gazier et des réseaux de chaleur ne sont pas calculées',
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
    return combineGeneticSelection({
      territory,
      animals: parameters.elevageDurable?.animaux,
      selection: projection.selectionGenetique,
      reduction: toBig(combination.reduction),
      context,
    }).map(({ evolution, appliedAssumptions: selectionAssumptions }) => ({
      combination: { ...combination, agricultureEvolution: evolution },
      statuses,
      appliedAssumptions: { ...appliedAssumptions, ...selectionAssumptions },
      scopeLimit: GENETIC_SELECTION_LIMIT,
      liftedLimits: [],
      sharedLimits: [],
    }))
  })
}

export { combineScenarioAgriculture }
