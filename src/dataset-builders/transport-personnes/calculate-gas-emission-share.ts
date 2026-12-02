import type BigNumber from 'bignumber.js'
import { sum } from '../../domain/big-number.ts'
import type { FleetCounts } from './calculate-fleet-emission-factor.ts'

// Source : le carburant gaz (GNV) du parc SDES, nommé « gaz » dans la source par maille
const GAS_FUEL = 'gaz'

// Source : élément neutre de l'addition
const NO_EMISSIONS = sum([])

function emissionsOf({ counts, fuel, factor }: { counts: FleetCounts; fuel: string; factor: string }): BigNumber {
  const vehicles = counts[fuel] ?? NO_EMISSIONS
  return vehicles.times(factor)
}

function calculateGasEmissionShare({
  counts,
  thermalEmissionFactors,
  gasEmissionFactor,
}: {
  counts: FleetCounts
  thermalEmissionFactors: Readonly<Record<string, string>>
  gasEmissionFactor: string
}): BigNumber {
  const thermalEmissions = sum(
    Object.entries(thermalEmissionFactors).map(([fuel, factor]) => emissionsOf({ counts, fuel, factor })),
  )
  if (thermalEmissions.isZero()) return NO_EMISSIONS
  const gasEmissions = emissionsOf({ counts, fuel: GAS_FUEL, factor: gasEmissionFactor })
  return gasEmissions.dividedBy(thermalEmissions)
}

export { calculateGasEmissionShare }
