import { sum } from '../../domain/big-number.ts'
import { KILOGRAMS_PER_TONNE } from '../../domain/mass-conversions.ts'
import { quantity, type TonnesCo2ePerYear } from '../../domain/units.ts'
import { ANIMAL_PARAMETERS } from './animal-parameters.ts'
import { ANIMAL_TYPES, type AnimalType } from './data/animal-types.ts'
import type { LivestockHeadcount } from './data/read-livestock-headcount.ts'
import { METHANE_GLOBAL_WARMING_POTENTIAL, ONE } from './emission-constants.ts'
import type { AnimalChange } from './calculate-elevage-durable-reduction.ts'

function calculateAnimalEntericKg({
  animalType,
  headcount,
  change,
}: {
  animalType: AnimalType
  headcount: LivestockHeadcount
  change: AnimalChange | undefined
}) {
  const remainingHeadcountShare = change === undefined ? ONE : ONE.minus(change.headcountReduction)
  const remainingEntericShare = change === undefined ? ONE : ONE.minus(change.entericEmissionReduction)
  const remainingHeads = headcount[animalType].times(remainingHeadcountShare)
  const remainingFactor = ANIMAL_PARAMETERS[animalType].entericEmissionFactor.times(remainingEntericShare)
  const methaneKg = remainingHeads.times(remainingFactor)
  return methaneKg.times(METHANE_GLOBAL_WARMING_POTENTIAL)
}

function calculateRemainingEntericEmissions({
  headcount,
  changes,
}: {
  headcount: LivestockHeadcount
  changes: readonly AnimalChange[]
}): TonnesCo2ePerYear {
  const emissionsKg = sum(
    ANIMAL_TYPES.map((animalType) =>
      calculateAnimalEntericKg({
        animalType,
        headcount,
        change: changes.find((change) => change.animalType === animalType),
      }),
    ),
  )
  return quantity<'TonnesCo2ePerYear'>(emissionsKg.dividedBy(KILOGRAMS_PER_TONNE).toFixed())
}

export { calculateRemainingEntericEmissions }
