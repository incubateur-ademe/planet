// Source : data.gouv.fr, « Émissions de gaz à effet de serre annuelles par secteur » (Ecolab) : un fichier par échelle, avec sa colonne de code ; les fichiers du paquet gardent le nom de colonne du code de territoire
const CITEPA_INVENTORY_LEVELS = [
  { file: 'regions.csv', source: 'sources/citepa-igt-regions.csv', sourceCodeColumn: 'geocode_region', codeColumn: 'code_region' },
  {
    file: 'departements.csv',
    source: 'sources/citepa-igt-departements.csv',
    sourceCodeColumn: 'geocode_departement',
    codeColumn: 'code_departement',
  },
  { file: 'epcis.csv', source: 'sources/citepa-igt-epcis.csv', sourceCodeColumn: 'geocode_epci', codeColumn: 'code_epci' },
] as const

type CitepaInventoryLevel = (typeof CITEPA_INVENTORY_LEVELS)[number]

export { CITEPA_INVENTORY_LEVELS }
export type { CitepaInventoryLevel }
