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

// Source : documentation fonctionnelle PlanET (juin 2026), 8.1.4 : l'intensité carbone de l'électricité et du gaz est embarquée ; 8.2.1 : PlanET ne modélise pas la sélection génétique, les régimes alimentaires, les besoins en quantité ni le développement du BIO, que la collectivité traduit dans les paramètres des leviers ; feuille SG Agriculture du tableur PlanET, bloc « Evolution structurelle » : mix électrique, mix gazier, réseaux de chaleur ; le hors périmètre (rizières, chaulage, brûlage, environ 13 %) n'évolue pas (feuille SG Agriculture, ligne 81 ; doc 8.3)
const AGRICULTURE_EVOLUTION_LIMIT: LeverLimit = {
  limit: 'Évolutions structurelles : mix énergétiques seulement',
  effect:
    'Le mix gazier suit par défaut les hypothèses de la SNBC3 (run 3), que la collectivité peut remplacer ; le mix électrique et les réseaux de chaleur sont ceux qu’elle saisit, sans série nationale, et ne sont pas calculés sinon ; tout est appliqué aux émissions restantes après les leviers. La sélection génétique, les régimes alimentaires, les besoins en quantité et le BIO ne sont pas modélisés (doc 8.2.1) : la collectivité les traduit dans les paramètres des leviers, par exemple la baisse des émissions entériques du levier élevage. Les produits pétroliers n’évoluent pas, et le hors périmètre (rizières, chaulage, brûlage de résidus, environ 13 % des émissions agricoles) reste constant',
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
