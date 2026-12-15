import type { HousingSurface, HousingType } from '../../domain/housing-surface.ts'
import type { ResidentialConsumption } from '../../domain/residential-consumption.ts'
import {
  calculateResidentialEmissionsReduction,
  createResidentialState,
} from '../../domain/residential-energy.ts'
import type { ResidentialEnergyVector } from '../../domain/residential-heating-shares.ts'
import type { Fraction, KgCo2ePerKwh, TonnesCo2ePerYear } from '../../domain/units.ts'
import { applyResidentielRenovation } from './apply-residentiel-renovation.ts'

function calculateResidentielRenovationReduction({
  renovatedFractions,
  consumption,
  housingSurfaces,
  heatEmissionFactor,
}: {
  renovatedFractions: Readonly<Record<HousingType, Fraction>>
  consumption: ResidentialConsumption
  housingSurfaces: Readonly<Record<ResidentialEnergyVector, HousingSurface>>
  heatEmissionFactor: KgCo2ePerKwh
}): TonnesCo2ePerYear {
  const before = createResidentialState({ consumption, heatEmissionFactor })
  const after = applyResidentielRenovation({ state: before, renovatedFractions, housingSurfaces })
  return calculateResidentialEmissionsReduction({ before, after })
}

export { calculateResidentielRenovationReduction }
