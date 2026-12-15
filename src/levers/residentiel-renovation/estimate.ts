import type { Result } from 'neverthrow'
import type { EstimationContext } from '../../application/estimate/estimation-context.ts'
import {
  toEstimateResult,
  type EstimateResult,
} from '../../application/estimate/estimate-result.ts'
import { getResidentialInputs } from '../../application/residential-consumption/get-residential-inputs.ts'
import type { DataSourceError } from '../../domain/data-source.ts'
import type { UnknownTerritory } from '../../domain/territory-index.ts'
import { calculateResidentielRenovationReduction } from './calculate-residentiel-renovation-reduction.ts'
import { readHousingSurfaces } from '../../application/residential-consumption/read-housing-surfaces.ts'
import type { ResidentielRenovationRequest } from './residentiel-renovation-request.ts'
import { resolveRenovatedFractions } from './resolve-renovated-fractions.ts'
import { toAppliedAssumptions } from './to-applied-assumptions.ts'

function estimate(
  { territory, parameters }: ResidentielRenovationRequest,
  { dataSource, getCommunesOf, getDepartementByCommune }: EstimationContext,
): Result<EstimateResult, DataSourceError | UnknownTerritory> {
  return getCommunesOf(territory).andThen((communes) =>
    getResidentialInputs({ dataSource, territory, communes }).andThen(
      ({ consumption, heatEmissionFactor }) =>
        readHousingSurfaces({ dataSource, territory, communes, getDepartementByCommune }).map(
          (housingSurfaces) =>
            toEstimateResult(
              calculateResidentielRenovationReduction({
                renovatedFractions: resolveRenovatedFractions(parameters),
                consumption,
                housingSurfaces,
                heatEmissionFactor,
              }),
              toAppliedAssumptions(parameters),
            ),
        ),
    ),
  )
}

export { estimate }
