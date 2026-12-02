import type { Result } from 'neverthrow'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { estimate as estimateBatimentsMachinesAgricoles } from '../levers/batiments-machines-agricoles/index.ts'
import { estimate as estimateElevageDurable } from '../levers/elevage-durable/index.ts'
import { estimate as estimateFertilisationAzotee } from '../levers/fertilisation-azotee/index.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'
import type { ScenarioOutcome } from './combination.ts'
import type { ScenarioAgricultureRequest } from './scenario-agriculture-request.ts'
import { requestedLever, sumLevers } from './sum-levers.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

// Source : documentation fonctionnelle PlanET (juin 2026), 8.1.4 : l'intensité carbone de l'électricité et du gaz est embarquée ; 8.2.1 : PlanET ne modélise pas la sélection génétique, les régimes alimentaires, les besoins en quantité ni le développement du BIO, que la collectivité traduit dans les paramètres des leviers ; feuille SG Agriculture du tableur PlanET, bloc « Evolution structurelle » : mix électrique, mix gazier, réseaux de chaleur ; le hors périmètre (rizières, chaulage, brûlage, environ 13 %) n'évolue pas (feuille SG Agriculture, ligne 81 ; doc 8.3)
// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.1 : « PlanET propose de ne pas modéliser ces influences » (régimes alimentaires, besoins en quantité, BIO, sélection génétique, intensité carbone des vecteurs) ; 8.3 : le hors périmètre n'évolue pas
const AGRICULTURE_STRUCTURAL_LIMIT: LeverLimit = {
  limit: 'Sans évolution structurelle',
  effect:
    'Comme le propose la documentation (8.2.1), ni les régimes alimentaires, ni les besoins en quantité, ni le BIO, ni la sélection génétique, ni l’intensité carbone des vecteurs (mix électrique, mix gazier, réseaux de chaleur) ne sont modélisés : la collectivité les traduit dans les paramètres des leviers. Le hors périmètre (rizières, chaulage, brûlage de résidus, environ 13 % des émissions agricoles) reste constant (8.3). Le tableur, feuille SG Agriculture, projette en revanche les mix énergétiques et la sélection génétique',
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
  ]).map(({ combination, statuses, appliedAssumptions }) => ({
    combination,
    statuses,
    appliedAssumptions,
    scopeLimit: WITHOUT_PROJECTION_LIMIT,
    liftedLimits: [],
    sharedLimits: [AGRICULTURE_STRUCTURAL_LIMIT],
  }))
}

export { combineScenarioAgriculture }
