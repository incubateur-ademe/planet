// Source : fiche de métadonnées du bouquet d'indicateurs communs Énergie-Climat des OREC (v2.5) : émissions de GES en approche cadastrale, secteur Résidentiel (0101.0101), Transport routier (0101.0105) et Autres transports (0101.0106), Déchets (0101.0110)
const OREC_INVENTORY_SECTORS = [
  { file: 'transports.csv', indicators: ['0101.0105', '0101.0106'] },
  { file: 'residentiel.csv', indicators: ['0101.0101'] },
  { file: 'dechets.csv', indicators: ['0101.0110'] },
] as const

type OrecInventorySector = (typeof OREC_INVENTORY_SECTORS)[number]

export { OREC_INVENTORY_SECTORS }
export type { OrecInventorySector }
