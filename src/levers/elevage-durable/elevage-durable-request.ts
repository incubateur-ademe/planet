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

function animalChangeSchema(animalType: AnimalType, frenchName: string) {
  const parameters = ANIMAL_PARAMETERS[animalType]
  return z.strictObject({
    fractionReductionEffectif: fractionSchema,
    fractionReductionEmissionsEnteriques: fractionSchema.optional(),
    partsCiblesEffluents: manureSharesSchema
      .refine(
        ({ liquide, solide, paturage, methanisation }) =>
          sum([liquide, solide, paturage, methanisation]).isEqualTo(ONE),
        {
          message: 'les quatre parts doivent faire exactement 1, par exemple liquide 0.5, solide 0.3, paturage 0.2 et methanisation 0',
          when: hasNoIssue,
        },
      )
      .refine(
        ({ liquide }) => parameters.methaneConversionFactors.liquid !== undefined || liquide.isZero(),
        {
          path: ['liquide'],
          message: `le lisier n’est pas un mode de gestion possible pour ${frenchName} : mettez liquide à 0`,
          when: hasNoIssue,
        },
      )
      .refine(({ methanisation }) => parameters.canBeDigested || methanisation.isZero(), {
        path: ['methanisation'],
        message: `la méthanisation n’a pas de facteur d’émission pour ${frenchName} : mettez methanisation à 0`,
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
        vachesLaitieres: animalChangeSchema('dairyCows', 'vachesLaitieres').optional(),
        autresBovins: animalChangeSchema('otherCattle', 'autresBovins').optional(),
        truies: animalChangeSchema('sows', 'truies').optional(),
        autresPorcins: animalChangeSchema('otherPigs', 'autresPorcins').optional(),
        chevres: animalChangeSchema('goats', 'chevres').optional(),
        ovins: animalChangeSchema('sheep', 'ovins').optional(),
        chevaux: animalChangeSchema('horses', 'chevaux').optional(),
        mulesEtAnes: animalChangeSchema('mulesAndDonkeys', 'mulesEtAnes').optional(),
        poulesPondeuses: animalChangeSchema('layingHens', 'poulesPondeuses').optional(),
        pouletsDeChair: animalChangeSchema('broilers', 'pouletsDeChair').optional(),
        autresVolailles: animalChangeSchema('otherPoultry', 'autresVolailles').optional(),
      })
      .refine((animals) => Object.values(animals).some((change) => change !== undefined), {
        message: 'changez au moins un type d’animal, par exemple { vachesLaitieres: { fractionReductionEffectif: 0.1, partsCiblesEffluents: { … } } }',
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
