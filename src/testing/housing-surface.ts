import type { HousingSurface } from '../domain/housing-surface.ts'
import { quantity } from '../domain/units.ts'

const NONE = quantity<'Fraction'>('0')

function housingSurfaceOf({ total, eligibleShare }: { total: string; eligibleShare: string }): HousingSurface {
  const eligible = quantity<'Fraction'>(eligibleShare)
  return {
    total: quantity<'SquareMetres'>(total),
    byType: {
      house: { standardShare: eligible, bbcShare: NONE },
      privateApartment: { standardShare: NONE, bbcShare: quantity<'Fraction'>(eligible.negated().plus(1).toFixed()) },
      socialApartment: { standardShare: NONE, bbcShare: NONE },
    },
  }
}

export { housingSurfaceOf }
