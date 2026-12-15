import type { InventoryScope, ResolvedInventory } from './inventory-at-date.ts'

// Source : choix de conception, non validé : les inventaires nationaux rangent en général l'incinération avec récupération d'énergie dans le secteur de l'énergie ; non vérifié pour l'inventaire territorialisé du CITEPA ni pour le bouquet des observatoires
const WASTE_ENERGY_RECOVERY_LIMIT =
  'La part des leviers compte l’incinération avec récupération d’énergie (opération R1), que les inventaires rangent en général dans le secteur de l’énergie plutôt que dans les déchets : si c’est le cas de cet inventaire, le hors périmètre déduit est sous-estimé d’autant, jusqu’à devenir négatif. Le classement n’est pas vérifié pour le CITEPA ni pour les observatoires'

// Source : inventaire territorialisé du CITEPA (IGT, format PCAET), décomposition de l'inventaire national SECTEN : l'électricité est comptée à la production, dans le secteur « Energie » du fichier, pas dans « Transports »
const TRANSPORT_ELECTRICITY_LIMIT =
  'La part des leviers compte l’électricité des véhicules électriques, que le secteur Transports du CITEPA ne compte pas (secteur Energie) : le hors périmètre déduit en est sous-estimé, d’un écart non chiffré, faible tant que la part de véhicules électriques l’est'

function toWasteInventoryScope(): InventoryScope {
  return { limit: WASTE_ENERGY_RECOVERY_LIMIT }
}

function toTransportInventoryScope(inventory: ResolvedInventory | undefined): InventoryScope {
  return inventory?.source === 'citepa' ? { limit: TRANSPORT_ELECTRICITY_LIMIT } : {}
}

export { toTransportInventoryScope, toWasteInventoryScope }
