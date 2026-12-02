import type { Result } from 'neverthrow'
import type { EstimationContext } from '../../application/estimate/estimation-context.ts'
import {
  toEstimateResult,
  type EstimateResult,
} from '../../application/estimate/estimate-result.ts'
import type { InvalidRequest } from '../../application/estimate/estimation-error.ts'
import { getResidentialInputs } from '../../application/residential-consumption/get-residential-inputs.ts'
import type { DataSourceError } from '../../domain/data-source.ts'
import type { UnknownTerritory } from '../../domain/territory-index.ts'
import {
  calculateCurrentUsefulShares,
  calculateResidentielChangementSystemeChauffageReduction,
} from './calculate-residentiel-changement-systeme-chauffage-reduction.ts'
import type { ResidentielChangementSystemeChauffageRequest } from './residentiel-changement-systeme-chauffage-request.ts'
import { resolveTargetShares } from './resolve-target-shares.ts'
import { toAppliedAssumptions } from './to-applied-assumptions.ts'

function estimate(
  { territory, parameters }: ResidentielChangementSystemeChauffageRequest,
  { dataSource, getCommunesOf }: EstimationContext,
): Result<EstimateResult, DataSourceError | UnknownTerritory | InvalidRequest> {
  const requested = {
    electricity: parameters.fractionCibleElectricite,
    naturalGas: parameters.fractionCibleGazNaturel,
    fuelOil: parameters.fractionCibleFioul,
    wood: parameters.fractionCibleBois,
    heat: parameters.fractionCibleReseauChaleur,
  }
  const hasUnspecifiedShare = Object.values(requested).some((share) => share === undefined)
  return getCommunesOf(territory)
    .andThen((communes) => getResidentialInputs({ dataSource, territory, communes }))
    .andThen(({ consumption, heatEmissionFactor }) =>
      resolveTargetShares({ requested, current: calculateCurrentUsefulShares({ consumption, initialConsumption: consumption }) }).map(
        (targetShares) =>
          toEstimateResult(
            calculateResidentielChangementSystemeChauffageReduction({
              targetShares,
              consumption,
              heatEmissionFactor,
            }),
            toAppliedAssumptions({ hasUnspecifiedShare }),
          ),
      ),
    )
}

export { estimate }
