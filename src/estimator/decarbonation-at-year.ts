import type BigNumber from 'bignumber.js'
import { toBig } from '../domain/big-number.ts'
import { interpolateAtYear } from '../domain/trajectory.ts'
import type { DecarbonationPoint } from './electricity-decarbonation-schema.ts'

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : la décarbonation est mesurée par rapport à l'année de référence 2023 des hypothèses SNBC3, où elle vaut 0
const REFERENCE_DECARBONATION: DecarbonationPoint = { year: toBig('2023'), share: toBig('0') }

// Source : choix de conception, non validé : sans décarbonation saisie, le facteur d'émission reste constant
const NO_DECARBONATION: BigNumber = toBig('0')

function decarbonationAt({
  decarbonation,
  year,
}: {
  decarbonation: readonly DecarbonationPoint[]
  year: BigNumber
}): BigNumber {
  const points = [REFERENCE_DECARBONATION, ...decarbonation].map(({ year: pointYear, share }) => ({
    year: pointYear,
    value: share,
  }))
  return interpolateAtYear({ points, year }).unwrapOr(NO_DECARBONATION)
}

export { decarbonationAt, NO_DECARBONATION }
