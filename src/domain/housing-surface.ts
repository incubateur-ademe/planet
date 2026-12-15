import type { Fraction, SquareMetres } from './units.ts'

// Source : data/residentiel-logements/manifest.json : types de logement des colonnes de surface (maison, appartement privé, appartement social)
const HOUSING_TYPES = ['house', 'privateApartment', 'socialApartment'] as const

type HousingType = (typeof HOUSING_TYPES)[number]

type HousingTypeSurface = {
  readonly standardShare: Fraction
  readonly bbcShare: Fraction
}

type HousingSurface = {
  readonly total: SquareMetres
  readonly byType: Readonly<Record<HousingType, HousingTypeSurface>>
}

export { HOUSING_TYPES }
export type { HousingSurface, HousingType, HousingTypeSurface }
