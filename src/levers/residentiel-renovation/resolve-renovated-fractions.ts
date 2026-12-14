import type { HousingType } from '../../domain/housing-surface.ts'
import { quantity, type Fraction } from '../../domain/units.ts'
import type { ResidentielRenovationParameters } from './residentiel-renovation-request.ts'

// Source : choix de conception, non validé : un type absent du pourcentage par type n'est pas rénové
const NOT_RENOVATED: Fraction = quantity<'Fraction'>('0')

function resolveRenovatedFractions({
  fractionParcRenove,
  fractionParcRenoveParType,
}: ResidentielRenovationParameters): Readonly<Record<HousingType, Fraction>> {
  const byType = fractionParcRenoveParType ?? {
    individuel: fractionParcRenove,
    collectifPrive: fractionParcRenove,
    collectifSocial: fractionParcRenove,
  }
  return {
    house: byType.individuel ?? NOT_RENOVATED,
    privateApartment: byType.collectifPrive ?? NOT_RENOVATED,
    socialApartment: byType.collectifSocial ?? NOT_RENOVATED,
  }
}

export { resolveRenovatedFractions }
