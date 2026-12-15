import type BigNumber from 'bignumber.js'
import {
  calculateResidentialVectorsEmissions,
  type ResidentialState,
  type ResidentialVector,
} from '../domain/residential-energy.ts'
import type { ResolvedInventory } from './inventory-at-date.ts'

// Source : inventaire territorialisé du CITEPA (IGT, format PCAET), décomposition de l'inventaire national SECTEN, qui compte chaque émission une fois, là où elle a lieu : l'électricité et la chaleur des réseaux sont dans le secteur « Energie » du fichier (data/citepa-inventaire/sources), pas dans « Résidentiel »
const VECTORS_OUTSIDE_CITEPA_RESIDENTIAL: readonly ResidentialVector[] = ['electricity', 'heat']

// Source : choix de conception, non validé : périmètre comparé annoncé à la suite de la source de l'inventaire
const CITEPA_RESIDENTIAL_SCOPE_NOTE =
  'le secteur Résidentiel du CITEPA ne compte pas l’électricité ni la chaleur des réseaux, rangées dans son secteur Energie : leurs émissions, comptées par les leviers, sont renvoyées dans notInInventoryEmissions et retirées de la part comparée à l’inventaire'

function calculateResidentialNotInInventoryEmissions({
  inventory,
  state,
}: {
  inventory: ResolvedInventory | undefined
  state: ResidentialState
}): BigNumber | undefined {
  if (inventory?.source !== 'citepa') return undefined
  return calculateResidentialVectorsEmissions({ state, vectors: VECTORS_OUTSIDE_CITEPA_RESIDENTIAL })
}

function toResidentialScopeNote(inventory: ResolvedInventory | undefined): string | undefined {
  return inventory?.source === 'citepa' ? CITEPA_RESIDENTIAL_SCOPE_NOTE : undefined
}

export { calculateResidentialNotInInventoryEmissions, toResidentialScopeNote }
