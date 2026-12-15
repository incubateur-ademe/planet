import type BigNumber from 'bignumber.js'
import { z } from 'zod'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import { fractionSchema, nonNegativeTonnesCo2ePerYearSchema } from '../application/estimate/shared-schemas.ts'
import { toOutput } from './chain-stages.ts'
import type { InventoryAtDate } from './combination.ts'

const enteredInventorySchema = z.strictObject({
  source: z.literal('saisie'),
  emissions: nonNegativeTonnesCo2ePerYearSchema,
})

const inventaireADateSchema = z.discriminatedUnion('source', [
  enteredInventorySchema,
  z.strictObject({ source: z.literal('citepa') }),
  z.strictObject({ source: z.literal('observatoires') }),
])

const transportInventaireADateSchema = z.discriminatedUnion('source', [
  enteredInventorySchema,
  z.strictObject({ source: z.literal('citepa'), partTransportPersonnes: fractionSchema.optional() }),
  z.strictObject({ source: z.literal('observatoires'), partTransportPersonnes: fractionSchema.optional() }),
])

type InventaireADate = z.output<typeof inventaireADateSchema> | z.output<typeof transportInventaireADateSchema>

type ResolvedInventory = {
  readonly emissions: BigNumber
  readonly source: InventaireADate['source']
  readonly year?: string
  readonly fallback?: true
  readonly description: string
  readonly limit: string
}

type OutOfScopeEntries = {
  readonly emissionsHorsPerimetre?: unknown
  readonly emissionsHorsPerimetreParVehicule?: unknown
} | undefined

// Source : choix de conception, non validé : message d'erreur d'un inventaire saisi avec un hors périmètre, qui se déduit de l'inventaire
const INVENTORY_OUT_OF_SCOPE_PAIR_MESSAGE =
  'saisissez soit inventaireADate, dont le hors périmètre se déduit, soit le hors périmètre dans projection, par exemple inventaireADate: { source: "saisie", emissions: 1200000 } sans emissionsHorsPerimetre'

function hasNoEnteredOutOfScope({
  inventaireADate,
  projection,
}: {
  inventaireADate?: InventaireADate | undefined
  projection?: OutOfScopeEntries
}): boolean {
  if (inventaireADate === undefined || projection === undefined) return true
  return projection.emissionsHorsPerimetre === undefined && projection.emissionsHorsPerimetreParVehicule === undefined
}

// Source : documentation fonctionnelle PlanET (juin 2026), fonctionnalités attendues : le bouquet des OREC est publié par EPCI ; message d'erreur d'une autre échelle
const OBSERVATORIES_LEVEL_MESSAGE =
  'le bouquet des observatoires régionaux n’est publié que par EPCI : pour une région ou un département, choisissez par exemple inventaireADate: { source: "citepa" } ou une valeur saisie'

function isObservatoriesOnEpci({
  territory,
  parameters,
}: {
  territory: { readonly level: string }
  parameters: { readonly inventaireADate?: InventaireADate | undefined }
}): boolean {
  return parameters.inventaireADate?.source !== 'observatoires' || territory.level === 'epci'
}

// Source : choix de conception, non validé : l'erreur d'échelle du bouquet des observatoires porte sur inventaireADate.source
const OBSERVATORIES_LEVEL_RULE = {
  path: ['parameters', 'inventaireADate', 'source'],
  error: OBSERVATORIES_LEVEL_MESSAGE,
  params: { code: 'invalid_combination' },
}

// Source : choix de conception, non validé : l'inventaire et le hors périmètre saisi s'excluent, l'erreur portant sur inventaireADate
const INVENTORY_OUT_OF_SCOPE_PAIR_RULE = {
  path: ['inventaireADate'],
  error: INVENTORY_OUT_OF_SCOPE_PAIR_MESSAGE,
  params: { code: 'invalid_combination' },
}

type InventoryComparison = {
  inventory: ResolvedInventory | undefined
  leverScopeEmissions: BigNumber
  notInInventoryEmissions?: BigNumber | undefined
}

function calculateComparedLeverEmissions({
  leverScopeEmissions,
  notInInventoryEmissions,
}: Omit<InventoryComparison, 'inventory'>): BigNumber {
  return notInInventoryEmissions === undefined ? leverScopeEmissions : leverScopeEmissions.minus(notInInventoryEmissions)
}

function deduceOutOfScopeEmissions({ inventory, ...comparison }: InventoryComparison): BigNumber | undefined {
  return inventory?.emissions.minus(calculateComparedLeverEmissions(comparison))
}

function toInventoryAtDate({ inventory, ...comparison }: InventoryComparison): { inventoryAtDate?: InventoryAtDate } {
  if (inventory === undefined) return {}
  const { notInInventoryEmissions } = comparison
  return {
    inventoryAtDate: {
      source: inventory.source,
      ...(inventory.year === undefined ? {} : { year: inventory.year }),
      ...(inventory.fallback === undefined ? {} : { fallback: inventory.fallback }),
      emissions: toOutput(inventory.emissions),
      ...(notInInventoryEmissions === undefined ? {} : { notInInventoryEmissions: toOutput(notInInventoryEmissions) }),
      outOfScopeEmissions: toOutput(inventory.emissions.minus(calculateComparedLeverEmissions(comparison))),
    },
  }
}

// Source : choix de conception, non validé : limite annoncée de tout inventaire à date
const INVENTORY_LIMIT =
  'La part calculée par les leviers ne retombe pas exactement sur l’inventaire : ses années et ses conventions diffèrent (les trajets domicile-travail des actifs du territoire, les déchets au lieu de traitement, les tonnes.km rapportées à la région). Le hors périmètre déduit peut donc être négatif ; il est renvoyé tel quel'

// Source : choix de conception, non validé : le hors périmètre est l'inventaire moins la part calculée par les leviers, annoncé à la suite de la source
const OUT_OF_SCOPE_DEDUCTION = 'le hors périmètre est l’inventaire moins la part calculée par les leviers (leverScopeEmissions)'

type InventoryScope = {
  readonly note?: string | undefined
  readonly limit?: string | undefined
}

function toInventoryAssumptions(inventory: ResolvedInventory | undefined, scope: InventoryScope = {}): AppliedAssumptions {
  if (inventory === undefined) return {}
  const deduction = scope.note === undefined ? OUT_OF_SCOPE_DEDUCTION : `${OUT_OF_SCOPE_DEDUCTION} ; ${scope.note}`
  const limit = scope.limit === undefined ? `${INVENTORY_LIMIT}. ${inventory.limit}` : `${INVENTORY_LIMIT}. ${scope.limit}. ${inventory.limit}`
  return {
    inventoryAtDate: {
      value: toOutput(inventory.emissions),
      source: `${inventory.description} ; ${deduction}`,
      limit,
    },
  }
}

export {
  deduceOutOfScopeEmissions,
  hasNoEnteredOutOfScope,
  INVENTORY_OUT_OF_SCOPE_PAIR_RULE,
  inventaireADateSchema,
  isObservatoriesOnEpci,
  OBSERVATORIES_LEVEL_RULE,
  toInventoryAssumptions,
  toInventoryAtDate,
  transportInventaireADateSchema,
}
export type { InventaireADate, InventoryScope, ResolvedInventory }
