import type BigNumber from 'bignumber.js'
import { z } from 'zod'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import {
  decimalInputSchema,
  fractionSchema,
  nonNegativeTonnesCo2ePerYearSchema,
} from '../application/estimate/shared-schemas.ts'
import { quantity } from '../domain/units.ts'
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

const agricultureInventaireADateSchema = z.discriminatedUnion('source', [
  enteredInventorySchema,
  z.strictObject({ source: z.literal('citepa') }),
])

type InventaireADate = z.output<typeof inventaireADateSchema> | z.output<typeof transportInventaireADateSchema>

type AgricultureInventaireADate = z.output<typeof agricultureInventaireADateSchema>

const netBalanceSchema = decimalInputSchema
  .transform((text) => quantity<'TonnesCo2ePerYear'>(text))
  .meta({ description: 'Solde net de l’UTCATF en tCO2e par an, négatif quand le territoire stocke' })

const utcatfInventaireADateSchema = z.discriminatedUnion('source', [
  z.strictObject({ source: z.literal('saisie'), emissions: netBalanceSchema }),
])

type UtcatfInventaireADate = z.output<typeof utcatfInventaireADateSchema>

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

function toInventoryAfterLevers({
  inventory,
  reduction,
}: {
  inventory: ResolvedInventory | undefined
  reduction: BigNumber
}): { inventoryAtDate?: InventoryAtDate } {
  if (inventory === undefined) return {}
  return {
    inventoryAtDate: {
      source: inventory.source,
      ...(inventory.year === undefined ? {} : { year: inventory.year }),
      emissions: toOutput(inventory.emissions),
      emissionsAfterLevers: toOutput(inventory.emissions.minus(reduction)),
    },
  }
}

// Source : choix de conception, non validé (décidé le 2026-12-15) : les leviers indépendants ne renvoient pas d'émissions de départ ; la dernière colonne est l'inventaire moins la somme de leurs réductions
const AFTER_LEVERS_DEDUCTION =
  'la dernière colonne est l’inventaire moins la somme des réductions des leviers (emissionsAfterLevers) ; les leviers, indépendants, ne renvoient pas d’émissions de départ : l’inventaire n’est pas partagé entre leur part et le hors périmètre'

// Source : choix de conception, non validé (décidé le 2026-12-14) : les définitions du secteur Agriculture diffèrent d'un inventaire à l'autre, une limite plutôt qu'une correction
const AGRICULTURE_INVENTORY_LIMIT =
  'Le contenu du secteur Agriculture diffère d’un inventaire à l’autre (engins, sylviculture, consommations d’énergie) ; les réductions sont calculées sur les données des leviers, pas sur l’inventaire, et l’année de l’inventaire n’est pas celle des leviers'

// Source : choix de conception, non validé (décidé le 2026-12-15) : l'inventaire de l'UTCATF est un solde net, saisi avec son signe
const UTCATF_INVENTORY_LIMIT =
  'L’inventaire de l’UTCATF est un solde net, négatif quand le territoire stocke : les leviers augmentent le stockage, la dernière colonne est donc plus basse que l’inventaire ; les réductions sont calculées sur les données des leviers, pas sur l’inventaire'

function toAfterLeversInventoryAssumptions({
  inventory,
  sectorLimit,
}: {
  inventory: ResolvedInventory | undefined
  sectorLimit: string
}): AppliedAssumptions {
  if (inventory === undefined) return {}
  return {
    inventoryAtDate: {
      value: toOutput(inventory.emissions),
      source: `${inventory.description} ; ${AFTER_LEVERS_DEDUCTION}`,
      limit: `${sectorLimit}. ${inventory.limit}`,
    },
  }
}

function toAgricultureInventoryAssumptions(inventory: ResolvedInventory | undefined): AppliedAssumptions {
  return toAfterLeversInventoryAssumptions({ inventory, sectorLimit: AGRICULTURE_INVENTORY_LIMIT })
}

function toUtcatfInventoryAssumptions(inventory: ResolvedInventory | undefined): AppliedAssumptions {
  return toAfterLeversInventoryAssumptions({ inventory, sectorLimit: UTCATF_INVENTORY_LIMIT })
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
  agricultureInventaireADateSchema,
  deduceOutOfScopeEmissions,
  hasNoEnteredOutOfScope,
  INVENTORY_OUT_OF_SCOPE_PAIR_RULE,
  inventaireADateSchema,
  isObservatoriesOnEpci,
  OBSERVATORIES_LEVEL_RULE,
  toAgricultureInventoryAssumptions,
  toInventoryAfterLevers,
  toInventoryAssumptions,
  toInventoryAtDate,
  toUtcatfInventoryAssumptions,
  transportInventaireADateSchema,
  utcatfInventaireADateSchema,
}
export type { AgricultureInventaireADate, InventaireADate, InventoryScope, ResolvedInventory, UtcatfInventaireADate }
