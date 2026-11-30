import { ok, type Result } from 'neverthrow'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { estimate as estimateHaies } from '../levers/haies/index.ts'
import { estimate as estimateOccupationDesSols } from '../levers/occupation-des-sols/index.ts'
import { estimate as estimatePratiquesStockantes } from '../levers/pratiques-stockantes/index.ts'
import { estimate as estimateProduitsBois } from '../levers/produits-bois/index.ts'
import type { ScenarioOutcome } from './combination.ts'
import type { ScenarioUtcatfRequest } from './scenario-utcatf-request.ts'
import { requestedLever, sumLevers } from './sum-levers.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

function combineScenarioUtcatf({
  request,
  context,
}: {
  request: ScenarioUtcatfRequest
  context: EstimationContext
}): Result<ScenarioOutcome, EstimationError> {
  const { territory, parameters } = request
  const { level } = territory
  return sumLevers([
    ...requestedLever({
      lever: 'haies',
      level,
      parameters: parameters.haies,
      estimate: (input) =>
        ok(
          estimateHaies({ id: 'haies', parameters: input.parameters }),
        ),
    }),
    ...requestedLever({
      lever: 'occupation_des_sols',
      level,
      parameters: parameters.occupationDesSols,
      estimate: (input) =>
        estimateOccupationDesSols(
          { id: 'occupation_des_sols', territory: { ...territory, level: input.level }, parameters: input.parameters },
          context,
        ),
    }),
    ...requestedLever({
      lever: 'produits_bois',
      level,
      parameters: parameters.produitsBois,
      estimate: (input) =>
        estimateProduitsBois(
          { id: 'produits_bois', territory: { ...territory, level: input.level }, parameters: input.parameters },
          context,
        ),
    }),
    ...requestedLever({
      lever: 'pratiques_stockantes',
      level,
      parameters: parameters.pratiquesStockantes,
      estimate: (input) =>
        ok(
          estimatePratiquesStockantes({ id: 'pratiques_stockantes', parameters: input.parameters }),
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

export { combineScenarioUtcatf }
