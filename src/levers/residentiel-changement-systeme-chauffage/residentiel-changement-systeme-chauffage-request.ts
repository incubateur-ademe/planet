import { z } from 'zod'
import { fractionSchema, territorySchema } from '../../application/estimate/shared-schemas.ts'
import { sum } from '../../domain/big-number.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'
import { quantity, type Fraction } from '../../domain/units.ts'

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.5 : « en modélisant un mix avec un total inférieur à 100 %, il est possible de prendre en compte l'effacement dû à l'autoconsommation locale » ; la somme des parts cibles vaut donc au plus 100 % (PlanET V1, Residentiel_ChgtSyst!B15, qui pousse à 100 %)
const TARGET_SHARES_TOTAL: Fraction = quantity<'Fraction'>('1')

type TargetShareParameters = {
  readonly fractionCibleElectricite?: Fraction | undefined
  readonly fractionCibleGazNaturel?: Fraction | undefined
  readonly fractionCibleFioul?: Fraction | undefined
  readonly fractionCibleBois?: Fraction | undefined
  readonly fractionCibleReseauChaleur?: Fraction | undefined
}

function givenShares(parameters: TargetShareParameters): readonly Fraction[] {
  return [
    parameters.fractionCibleElectricite,
    parameters.fractionCibleGazNaturel,
    parameters.fractionCibleFioul,
    parameters.fractionCibleBois,
    parameters.fractionCibleReseauChaleur,
  ].filter((share): share is Fraction => share !== undefined)
}

const residentielChangementSystemeChauffageRequestSchema = z.strictObject({
  id: z.literal('residentiel_changement_systeme_chauffage'),
  territory: territorySchema,
  parameters: z
    .strictObject({
      fractionCibleElectricite: fractionSchema.optional(),
      fractionCibleGazNaturel: fractionSchema.optional(),
      fractionCibleFioul: fractionSchema.optional(),
      fractionCibleBois: fractionSchema.optional(),
      fractionCibleReseauChaleur: fractionSchema.optional(),
    })
    .refine(
      (parameters) => sum(givenShares(parameters)).isLessThanOrEqualTo(TARGET_SHARES_TOTAL),
      {
        path: [],
        message: 'les parts cibles données doivent faire au plus 1 ensemble, par exemple 0.5, 0.2 et 0.1',
        when: ({ issues }) => issues.length === 0,
      },
    ),
})

type ResidentielChangementSystemeChauffageRequestInput = z.input<
  typeof residentielChangementSystemeChauffageRequestSchema
>

type ResidentielChangementSystemeChauffageRequest = z.output<
  typeof residentielChangementSystemeChauffageRequestSchema
> & {
  readonly territory: {
    readonly level: ComputedLevels<'residentiel_changement_systeme_chauffage'>
  }
}

export { residentielChangementSystemeChauffageRequestSchema }
export type {
  ResidentielChangementSystemeChauffageRequest,
  ResidentielChangementSystemeChauffageRequestInput,
}
