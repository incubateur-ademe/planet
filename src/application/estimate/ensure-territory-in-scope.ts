import { err, ok, Result } from 'neverthrow'
import type { DataSourceError } from '../../domain/data-source.ts'
import type { Level, Territory } from '../../domain/territory.ts'
import type { EstimationContext } from './estimation-context.ts'
import { territoryOutOfScope, type TerritoryOutOfScope } from './estimation-error.ts'

// Source : documentation fonctionnelle PlanET (juin 2026), 3.4 : « PlanET dans sa première version ne couvre pas la Corse et les Outre-Mer »
const CORSICA_REGION = '94'

// Source : documentation fonctionnelle PlanET (juin 2026), 3.4 : départements de Corse-du-Sud et de Haute-Corse
const CORSICA_DEPARTEMENTS: readonly string[] = ['2A', '2B']

function isWhollyInCorsica({
  territory,
  context,
}: {
  territory: Territory<Level>
  context: EstimationContext
}): Result<boolean, DataSourceError> {
  return context.getCommunesOf(territory).match(
    (communes) =>
      Result.combine(communes.map((commune) => context.getRegionByCommune(commune))).map(
        (regions) => regions.length > 0 && regions.every((region) => region === CORSICA_REGION),
      ),
    (error) => (error.kind === 'unknown_territory' ? ok(false) : err(error)),
  )
}

function isOutOfScope({
  territory,
  context,
}: {
  territory: Territory<Level>
  context: EstimationContext
}): Result<boolean, DataSourceError> {
  if (territory.level === 'region') return ok(territory.code === CORSICA_REGION)
  if (territory.level === 'departement') return ok(CORSICA_DEPARTEMENTS.includes(territory.code))
  return isWhollyInCorsica({ territory, context })
}

function ensureTerritoryInScope({
  territory,
  context,
}: {
  territory: Territory<Level>
  context: EstimationContext
}): Result<void, TerritoryOutOfScope | DataSourceError> {
  return isOutOfScope({ territory, context }).andThen((outOfScope) =>
    outOfScope ? err(territoryOutOfScope({ level: territory.level, code: territory.code })) : ok(undefined),
  )
}

export { ensureTerritoryInScope }
