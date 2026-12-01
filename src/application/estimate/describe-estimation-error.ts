import { match } from 'ts-pattern'
import type { InvalidDatasetReason } from '../../domain/data-source.ts'
import type { Level } from '../../domain/territory.ts'
import type { InvalidRequest, InvalidRequestIssueCode, SolveError } from './estimation-error.ts'

// Source : choix de conception, non validé : texte français de chaque code d'issue, destiné à l'utilisateur d'un service qui expose le paquet
const ISSUE_DESCRIPTIONS: Readonly<Record<InvalidRequestIssueCode, string>> = {
  not_an_object: 'la requête doit être un objet',
  unknown_lever: 'levier inconnu',
  unknown_parameter: 'paramètre inconnu',
  required: 'valeur obligatoire manquante',
  invalid_type: 'type de valeur invalide',
  not_a_decimal: 'nombre décimal attendu, en texte ou en nombre',
  out_of_range: 'valeur hors des bornes admises',
  invalid_combination: 'combinaison de valeurs invalide',
  invalid_value: 'valeur invalide',
}

// Source : choix de conception, non validé : texte français de chaque raison d'un jeu de données invalide, destiné à l'utilisateur d'un service qui expose le paquet
const DATASET_REASON_DESCRIPTIONS: Readonly<Record<InvalidDatasetReason, string>> = {
  unknown_dataset: 'jeu de données inconnu',
  invalid_manifest: 'manifeste invalide',
  unreadable: 'fichier illisible',
  malformed_csv: 'CSV mal formé',
  checksum_mismatch: 'empreinte sha256 différente de celle du manifeste',
  not_utf8: 'fichier non encodé en UTF-8',
  empty_dataset: 'jeu de données vide',
  columns_mismatch: 'colonnes différentes de celles du manifeste',
  control_total_mismatch: 'total de contrôle différent de celui du manifeste',
  excess_precision: 'précision décimale excessive',
  scientific_notation: 'notation scientifique interdite',
  decimal_comma: 'virgule décimale interdite',
  missing_key_column: 'colonne de clé absente',
  empty_key: 'clé vide',
  duplicate_key: 'clé en double',
  level_mismatch: 'niveau de territoire différent de celui du jeu',
}

// Source : choix de conception, non validé : nom français de chaque niveau de territoire
const LEVEL_NAMES: Readonly<Record<Level, string>> = {
  region: 'région',
  departement: 'département',
  epci: 'EPCI',
}

function describeIssues(issues: InvalidRequest['issues']): string {
  if (issues.length === 0) return 'Requête invalide.'
  const described = issues.map(({ parameter, code }) => `${parameter} : ${ISSUE_DESCRIPTIONS[code]}`)
  return `Requête invalide : ${described.join(' ; ')}.`
}

function describeEstimationError(error: SolveError): string {
  return match(error)
    .with({ kind: 'invalid_request' }, ({ issues }) => describeIssues(issues))
    .with(
      { kind: 'level_not_computed' },
      ({ lever, level }) => `Le levier ${lever} n’est pas calculé au niveau ${LEVEL_NAMES[level]}.`,
    )
    .with(
      { kind: 'territory_out_of_scope' },
      ({ level, code }) =>
        `Territoire hors du périmètre de PlanET V1 : ${LEVEL_NAMES[level]} « ${code} ». La première version ne couvre pas la Corse (documentation fonctionnelle, 3.4).`,
    )
    .with(
      { kind: 'unknown_territory' },
      ({ level, code }) => `Territoire inconnu : ${LEVEL_NAMES[level]} « ${code} ».`,
    )
    .with(
      { kind: 'missing_data' },
      ({ dataset, key }) => `Aucune donnée pour « ${key} » dans le jeu ${dataset}.`,
    )
    .with(
      { kind: 'invalid_dataset' },
      ({ dataset, reason, detail }) => `Jeu de données ${dataset} invalide : ${DATASET_REASON_DESCRIPTIONS[reason]} (${detail}).`,
    )
    .with(
      { kind: 'unreachable_target' },
      ({ solveFor, minReduction, maxReduction }) =>
        `Objectif inatteignable avec ${solveFor} : la réduction possible va de ${minReduction} à ${maxReduction} tCO2e par an.`,
    )
    .with(
      { kind: 'non_monotonic_parameter' },
      ({ solveFor }) => `La réduction ne varie pas de façon continue et croissante avec ${solveFor}.`,
    )
    .exhaustive()
}

export { describeEstimationError }
