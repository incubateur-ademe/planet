import {
  calculateResidentialEmissionsReduction,
  createResidentialState,
} from '../../domain/residential-energy.ts'
import type { ResidentialConsumption } from '../../domain/residential-consumption.ts'
import type { KgCo2ePerKwh, TonnesCo2ePerYear } from '../../domain/units.ts'
import { applyResidentielSobriete, type SobrietyFractions } from './apply-residentiel-sobriete.ts'

function calculateResidentielSobrieteReduction({
  sobrietyFractions,
  consumption,
  heatEmissionFactor,
}: {
  sobrietyFractions: SobrietyFractions
  consumption: ResidentialConsumption
  heatEmissionFactor: KgCo2ePerKwh
}): TonnesCo2ePerYear {
  const before = createResidentialState({ consumption, heatEmissionFactor })
  const after = applyResidentielSobriete({ state: before, sobrietyFractions })
  return calculateResidentialEmissionsReduction({ before, after })
}

export { calculateResidentielSobrieteReduction }
export type { SobrietyFractions }
