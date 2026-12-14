import type BigNumber from 'bignumber.js'
import { z } from 'zod'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import { nonNegativeTonnesCo2ePerYearSchema } from '../application/estimate/shared-schemas.ts'
import { toOutput } from './chain-stages.ts'
import type { InventoryAtDate } from './combination.ts'

const inventaireADateSchema = z.discriminatedUnion('source', [
  z.strictObject({ source: z.literal('saisie'), emissions: nonNegativeTonnesCo2ePerYearSchema }),
])

type InventaireADate = z.output<typeof inventaireADateSchema>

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

// Source : choix de conception, non validé : l'inventaire et le hors périmètre saisi s'excluent, l'erreur portant sur inventaireADate
const INVENTORY_OUT_OF_SCOPE_PAIR_RULE = {
  path: ['inventaireADate'],
  message: INVENTORY_OUT_OF_SCOPE_PAIR_MESSAGE,
  params: { code: 'invalid_combination' },
}

function deduceOutOfScopeEmissions({
  inventaireADate,
  inScopeEmissions,
}: {
  inventaireADate: InventaireADate | undefined
  inScopeEmissions: BigNumber
}): BigNumber | undefined {
  return inventaireADate?.emissions.minus(inScopeEmissions)
}

function toInventoryAtDate({
  inventaireADate,
  inScopeEmissions,
}: {
  inventaireADate: InventaireADate | undefined
  inScopeEmissions: BigNumber
}): { inventoryAtDate?: InventoryAtDate } {
  if (inventaireADate === undefined) return {}
  return {
    inventoryAtDate: {
      emissions: toOutput(inventaireADate.emissions),
      inScopeEmissions: toOutput(inScopeEmissions),
      outOfScopeEmissions: toOutput(inventaireADate.emissions.minus(inScopeEmissions)),
    },
  }
}

// Source : documentation fonctionnelle PlanET (juin 2026), 6.3 : « L'inventaire à date est l'inventaire territorial réalisé par l'observatoire ou agence locale » ; tableur PlanET, feuille Synthèse, B8 : « peut être renseigné par la collectivité »
const INVENTORY_SOURCE =
  'Valeur saisie, tirée de l’inventaire territorial de l’observatoire ou de l’agence locale (documentation fonctionnelle PlanET, juin 2026, 6.3 ; feuille Synthèse du tableur, B8) ; le hors périmètre est l’inventaire moins la part calculée par les leviers (baselineEmissions)'

// Source : choix de conception, non validé : limite annoncée de l'inventaire saisi
const INVENTORY_LIMIT =
  'La part calculée par les leviers ne retombe pas exactement sur l’inventaire : ses années et ses conventions diffèrent (les trajets domicile-travail des actifs du territoire, les déchets au lieu de traitement, les tonnes.km rapportées à la région). Le hors périmètre déduit peut donc être négatif ; il est renvoyé tel quel'

function toInventoryAssumptions(inventaireADate: InventaireADate | undefined): AppliedAssumptions {
  if (inventaireADate === undefined) return {}
  return {
    inventoryAtDate: {
      value: inventaireADate.emissions.toFixed(),
      source: INVENTORY_SOURCE,
      limit: INVENTORY_LIMIT,
    },
  }
}

export {
  deduceOutOfScopeEmissions,
  hasNoEnteredOutOfScope,
  INVENTORY_OUT_OF_SCOPE_PAIR_RULE,
  inventaireADateSchema,
  toInventoryAssumptions,
  toInventoryAtDate,
}
export type { InventaireADate }
