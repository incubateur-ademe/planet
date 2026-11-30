import type { AppliedAssumptions } from '../../application/estimate/estimate-result.ts'
import { NATIONAL_HEATING_SHARES_ASSUMPTION } from './national-heating-shares-assumption.ts'
import { UNSPECIFIED_TARGET_SHARES_ASSUMPTION } from './unspecified-target-shares-assumption.ts'

function toAppliedAssumptions({ hasUnspecifiedShare }: { hasUnspecifiedShare: boolean }): AppliedAssumptions {
  return {
    nationalHeatingShares: NATIONAL_HEATING_SHARES_ASSUMPTION,
    ...(hasUnspecifiedShare ? { unspecifiedTargetShares: UNSPECIFIED_TARGET_SHARES_ASSUMPTION } : {}),
  }
}

export { toAppliedAssumptions }
