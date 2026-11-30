import { z } from 'zod'
import { fractionSchema, territorySchema } from '../../application/estimate/shared-schemas.ts'
import { sum } from '../../domain/big-number.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'
import { ANIMAL_PARAMETERS } from './animal-parameters.ts'
import type { AnimalType } from './data/animal-types.ts'
import { ONE } from './emission-constants.ts'

const manureSharesSchema = z.strictObject({
  liquide: fractionSchema,
  solide: fractionSchema,
  paturage: fractionSchema,
  methanisation: fractionSchema,
})

function hasNoIssue({ issues }: { issues: readonly unknown[] }): boolean {
  return issues.length === 0
}

function animalChangeSchema(animalType: AnimalType) {
  const parameters = ANIMAL_PARAMETERS[animalType]
  return z.strictObject({
    fractionReductionEffectif: fractionSchema,
    fractionReductionEmissionsEnteriques: fractionSchema.optional(),
    partsCiblesEffluents: manureSharesSchema
      .refine(
        ({ liquide, solide, paturage, methanisation }) =>
          sum([liquide, solide, paturage, methanisation]).isEqualTo(ONE),
        { message: 'must add up to 100%', when: hasNoIssue },
      )
      .refine(
        ({ liquide }) => parameters.methaneConversionFactors.liquid !== undefined || liquide.isZero(),
        {
          path: ['liquide'],
          message: `liquid manure is not an available management mode for ${animalType}`,
          when: hasNoIssue,
        },
      )
      .refine(({ methanisation }) => parameters.canBeDigested || methanisation.isZero(), {
        path: ['methanisation'],
        message: `anaerobic digestion has no emission factor for ${animalType}`,
        when: hasNoIssue,
      }),
  })
}

type FrenchAnimalChange = z.output<ReturnType<typeof animalChangeSchema>>

function toAnimalChange(change: FrenchAnimalChange) {
  const { liquide, solide, paturage, methanisation } = change.partsCiblesEffluents
  return {
    headcountReductionFraction: change.fractionReductionEffectif,
    ...(change.fractionReductionEmissionsEnteriques === undefined
      ? {}
      : { entericEmissionReductionFraction: change.fractionReductionEmissionsEnteriques }),
    targetManureShares: { liquid: liquide, solid: solide, pasture: paturage, anaerobicDigestion: methanisation },
  }
}

type AnimalChangeOutput = ReturnType<typeof toAnimalChange>

function entry<K extends AnimalType>(key: K, change: FrenchAnimalChange | undefined): { [P in K]?: AnimalChangeOutput } {
  return change === undefined ? {} : ({ [key]: toAnimalChange(change) } as { [P in K]?: AnimalChangeOutput })
}

const elevageDurableRequestSchema = z.strictObject({
  id: z.literal('elevage_durable'),
  territory: territorySchema,
  parameters: z.strictObject({
    animaux: z
      .strictObject({
        vachesLaitieres: animalChangeSchema('dairyCows').optional(),
        autresBovins: animalChangeSchema('otherCattle').optional(),
        truies: animalChangeSchema('sows').optional(),
        autresPorcins: animalChangeSchema('otherPigs').optional(),
        chevres: animalChangeSchema('goats').optional(),
        ovins: animalChangeSchema('sheep').optional(),
        chevaux: animalChangeSchema('horses').optional(),
        mulesEtAnes: animalChangeSchema('mulesAndDonkeys').optional(),
        poulesPondeuses: animalChangeSchema('layingHens').optional(),
        pouletsDeChair: animalChangeSchema('broilers').optional(),
        autresVolailles: animalChangeSchema('otherPoultry').optional(),
      })
      .refine((animals) => Object.values(animals).some((change) => change !== undefined), {
        message: 'must change at least one animal type',
        when: hasNoIssue,
      })
      .transform((animals) => ({
        ...entry('dairyCows', animals.vachesLaitieres),
        ...entry('otherCattle', animals.autresBovins),
        ...entry('sows', animals.truies),
        ...entry('otherPigs', animals.autresPorcins),
        ...entry('goats', animals.chevres),
        ...entry('sheep', animals.ovins),
        ...entry('horses', animals.chevaux),
        ...entry('mulesAndDonkeys', animals.mulesEtAnes),
        ...entry('layingHens', animals.poulesPondeuses),
        ...entry('broilers', animals.pouletsDeChair),
        ...entry('otherPoultry', animals.autresVolailles),
      })),
  }),
})

type ElevageDurableRequestInput = z.input<typeof elevageDurableRequestSchema>

type ElevageDurableRequest = z.output<typeof elevageDurableRequestSchema> & {
  readonly territory: { readonly level: ComputedLevels<'elevage_durable'> }
}

export { elevageDurableRequestSchema }
export type { ElevageDurableRequest, ElevageDurableRequestInput }
