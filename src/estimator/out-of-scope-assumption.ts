import type BigNumber from 'bignumber.js'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'

function toOutOfScopeAssumptions({
  emissions,
  source,
  limit,
}: {
  emissions: BigNumber | undefined
  source: string
  limit: string
}): AppliedAssumptions {
  if (emissions === undefined) return {}
  return { outOfScopeEmissions: { value: emissions.toFixed(), source, limit } }
}

export { toOutOfScopeAssumptions }
