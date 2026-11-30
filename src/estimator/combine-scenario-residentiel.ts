import { Result, ok } from 'neverthrow'
import { getResidentialInputs } from '../application/residential-consumption/get-residential-inputs.ts'
import { readHousingSurfaces } from '../application/residential-consumption/read-housing-surfaces.ts'
import { computedStatusOf } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import type { DataSourceError } from '../domain/data-source.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import { createResidentialState } from '../domain/residential-energy.ts'
import { toChangementSystemeAssumptions } from '../levers/residentiel-changement-systeme-chauffage/index.ts'
import { toRenovationAssumptions } from '../levers/residentiel-renovation/index.ts'
import { combineResidentialLevers } from './combine-residential-levers.ts'
import type { ScenarioOutcome } from './combination.ts'
import type { ScenarioResidentielRequest } from './scenario-residentiel-request.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

// Source : choix de conception, non validé : les leviers du scénario Résidentiel, dont le niveau du territoire doit être calculé pour que le scénario le soit
const SCENARIO_RESIDENTIEL_LEVERS: readonly LeverId[] = [
  'residentiel_renovation',
  'residentiel_changement_systeme_chauffage',
  'residentiel_sobriete',
]

// Source : choix de conception, non validé : la rénovation et le changement de système annoncent la même hypothèse nationalHeatingShares avec des textes différents ; celle de la rénovation prend ce nom quand les deux leviers sont demandés
const RENOVATION_NATIONAL_HEATING_SHARES = 'renovationNationalHeatingShares'

function toResidentielAssumptions(parameters: ScenarioResidentielRequest['parameters']): AppliedAssumptions {
  const { renovation, changementSystemeChauffage } = parameters
  const changementAssumptions =
    changementSystemeChauffage === undefined
      ? {}
      : toChangementSystemeAssumptions({
          hasUnspecifiedShare: [
            changementSystemeChauffage.targetElectricityShareFraction,
            changementSystemeChauffage.targetNaturalGasShareFraction,
            changementSystemeChauffage.targetFuelOilShareFraction,
            changementSystemeChauffage.targetWoodShareFraction,
            changementSystemeChauffage.targetHeatNetworkShareFraction,
          ].some((share) => share === undefined),
        })
  if (renovation === undefined) return changementAssumptions
  const renovationAssumptions = Object.fromEntries(
    Object.entries(toRenovationAssumptions()).map(([name, assumption]) => [
      name === 'nationalHeatingShares' && changementSystemeChauffage !== undefined
        ? RENOVATION_NATIONAL_HEATING_SHARES
        : name,
      assumption,
    ]),
  )
  return { ...renovationAssumptions, ...changementAssumptions }
}

function combineScenarioResidentiel({
  request,
  context,
}: {
  request: ScenarioResidentielRequest
  context: EstimationContext
}): Result<ScenarioOutcome, EstimationError> {
  const { territory, parameters } = request
  const { dataSource, getCommunesOf, getDepartementByCommune } = context
  return Result.combine(
    SCENARIO_RESIDENTIEL_LEVERS.map((lever) => computedStatusOf({ lever, level: territory.level })),
  ).andThen((statuses) =>
    getCommunesOf(territory)
      .andThen((communes) =>
        getResidentialInputs({ dataSource, territory, communes }).andThen((inputs) =>
          parameters.renovation === undefined
            ? ok<{ inputs: typeof inputs; housingSurfaces: undefined }, DataSourceError>({ inputs, housingSurfaces: undefined })
            : readHousingSurfaces({ dataSource, territory, communes, getDepartementByCommune }).map(
                (housingSurfaces) => ({ inputs, housingSurfaces }),
              ),
        ),
      )
      .andThen(({ inputs, housingSurfaces }) =>
        combineResidentialLevers({
          state: createResidentialState(inputs),
          parameters,
          housingSurfaces,
        }),
      )
      .map((combination) => ({
        combination,
        statuses,
        appliedAssumptions: toResidentielAssumptions(parameters),
        scopeLimit: WITHOUT_PROJECTION_LIMIT,
        liftedLimits: [],
        sharedLimits: [],
      })),
  )
}

export { combineScenarioResidentiel }
