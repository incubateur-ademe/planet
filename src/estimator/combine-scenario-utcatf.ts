import { ok, type Result } from 'neverthrow'
import { toBig } from '../domain/big-number.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { estimate as estimateHaies } from '../levers/haies/index.ts'
import { estimate as estimateOccupationDesSols } from '../levers/occupation-des-sols/index.ts'
import { estimate as estimatePratiquesStockantes } from '../levers/pratiques-stockantes/index.ts'
import { estimate as estimateProduitsBois } from '../levers/produits-bois/index.ts'
import type { ScenarioOutcome } from './combination.ts'
import { combineUtcatfEvolution } from './combine-utcatf-evolution.ts'
import { toInventoryAfterLevers, toUtcatfInventoryAssumptions } from './inventory-at-date.ts'
import { resolveUtcatfInventoryAtDate } from './resolve-inventory-at-date.ts'
import type { ScenarioUtcatfRequest } from './scenario-utcatf-request.ts'
import { requestedLever, sumLevers } from './sum-levers.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.7 : les évolutions modélisées sont l'arrachage des haies, la chute du puits forestier, l'artificialisation et sa limitation, le retournement des prairies permanentes et sa limitation ; la destruction des zones humides figure dans la feuille SG UTCATF
const STRUCTURAL_EVOLUTION_LIMIT: LeverLimit = {
  limit: 'Évolutions structurelles saisies et puits forestier de la SNBC3',
  effect:
    'Les émissions des évolutions structurelles sont celles des rythmes saisis par la collectivité, multipliées par les facteurs ALDO moyens du territoire, et de la chute nette du puits forestier de la SNBC3 ramenée au territoire ; elles sont annoncées à l’horizon, en tCO2e par an, et comparées à la réduction des leviers à date',
}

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
  ]).andThen(({ combination: summed, statuses, appliedAssumptions: leverAssumptions }) => {
    const inventory = resolveUtcatfInventoryAtDate(parameters.inventaireADate)
    const combination = { ...summed, ...toInventoryAfterLevers({ inventory, reduction: toBig(summed.reduction) }) }
    const appliedAssumptions = { ...leverAssumptions, ...toUtcatfInventoryAssumptions(inventory) }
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
    return combineUtcatfEvolution({
      dataSource: context.dataSource,
      territory,
      projection,
      reduction: toBig(combination.reduction),
    }).map(({ evolution, appliedAssumptions: evolutionAssumptions }) => ({
      combination: { ...combination, structuralEvolution: evolution },
      statuses,
      appliedAssumptions: { ...appliedAssumptions, ...evolutionAssumptions },
      scopeLimit: STRUCTURAL_EVOLUTION_LIMIT,
      liftedLimits: [],
      sharedLimits: [],
    }))
  })
}

export { combineScenarioUtcatf }
