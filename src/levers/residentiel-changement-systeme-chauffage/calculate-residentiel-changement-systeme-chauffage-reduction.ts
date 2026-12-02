import type { ResidentialConsumption } from '../../domain/residential-consumption.ts'
import {
  calculateResidentialEmissionsReduction,
  createResidentialState,
} from '../../domain/residential-energy.ts'
import type { KgCo2ePerKwh, TonnesCo2ePerYear } from '../../domain/units.ts'
import {
  applyResidentielChangementSystemeChauffage,
  calculateCurrentUsefulShares,
  type CurrentUsefulShares,
  type TargetShares,
} from './apply-residentiel-changement-systeme-chauffage.ts'

function calculateResidentielChangementSystemeChauffageReduction({
  targetShares,
  consumption,
  heatEmissionFactor,
}: {
  targetShares: TargetShares
  consumption: ResidentialConsumption
  heatEmissionFactor: KgCo2ePerKwh
}): TonnesCo2ePerYear {
  const before = createResidentialState({ consumption, heatEmissionFactor })
  const after = applyResidentielChangementSystemeChauffage({ state: before, targetShares, initialConsumption: consumption })
  return calculateResidentialEmissionsReduction({ before, after })
}

export { calculateCurrentUsefulShares, calculateResidentielChangementSystemeChauffageReduction }
export type { CurrentUsefulShares, TargetShares }
