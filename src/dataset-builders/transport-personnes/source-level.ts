const sourceLevels = ['REG', 'DEP', 'EPCI'] as const

type SourceLevel = (typeof sourceLevels)[number]

// Source : sources/personnes de la fiche d'analyse 11 : l'Insee et le SDES rangent les trajets hors du champ (étranger, commune inconnue) sous les codes 99 (région), 999 (département), ZZZZZZZZZ et 999999999 (EPCI) ; 999999999 porte les trajets du code 999 côté travail
const OUT_OF_SCOPE_CODES: Readonly<Record<SourceLevel, readonly string[]>> = {
  REG: ['99'],
  DEP: ['999'],
  EPCI: ['ZZZZZZZZZ', '999999999'],
}

// Source : Insee, base « mobilités professionnelles » 2022 : les communes de la Métropole du Grand Paris hors Paris y sont rangées sous les codes de ses onze établissements publics territoriaux, absents de l'index des territoires (data/territoires/communes.csv, EPCI 200054781)
const GRAND_PARIS_TERRITORIAL_ESTABLISHMENTS: readonly string[] = [
  '200057867',
  '200057875',
  '200057941',
  '200057966',
  '200057974',
  '200057982',
  '200057990',
  '200058006',
  '200058014',
  '200058097',
  '200058790',
]

// Source : data/territoires/communes.csv, EPCI de la Métropole du Grand Paris
const GRAND_PARIS_METROPOLIS = '200054781'

function toIndexedCode({ level, code }: { level: SourceLevel; code: string }): string {
  return level === 'EPCI' && GRAND_PARIS_TERRITORIAL_ESTABLISHMENTS.includes(code) ? GRAND_PARIS_METROPOLIS : code
}

function isInScope({ level, code }: { level: SourceLevel; code: string }): boolean {
  return !OUT_OF_SCOPE_CODES[level].includes(code)
}

function toTerritoryKey({ level, code }: { level: SourceLevel; code: string }): string {
  return `${level}|${code}`
}

export { isInScope, sourceLevels, toIndexedCode, toTerritoryKey }
export type { SourceLevel }
