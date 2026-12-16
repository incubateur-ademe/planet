import { uniq } from 'es-toolkit'
import type { LeverId } from '../../domain/lever-registry.ts'
import type { ProducerId } from './producers.ts'
import type { DatasetSummary } from './read-dataset-entries.ts'
import type { SourcedConstant } from './read-sourced-constants.ts'
import type { ConstantsWithoutData, LicenceStatus, Producer, Role, Scenario, Step } from './source-usage.ts'
import type { Usage } from './source-usages.ts'

type SourcesInputs = {
  readonly usages: readonly Usage[]
  readonly producers: Readonly<Record<ProducerId, Producer>>
  readonly datasets: readonly DatasetSummary[]
  readonly constants: readonly SourcedConstant[]
  readonly constantsWithoutData: readonly ConstantsWithoutData[]
}

// Source : src/estimator/combine-scenario-*.ts : les six scénarios globaux, et les leviers appelés seuls hors de tout scénario
const SCENARIO_TITLES: Readonly<Record<Scenario, string>> = {
  personnes: 'Transport de personnes (`scenario_personnes`)',
  marchandises: 'Transport de marchandises (`scenario_marchandises`)',
  residentiel: 'Résidentiel (`scenario_residentiel`)',
  dechets: 'Déchets (`scenario_dechets`)',
  agriculture: 'Agriculture (`scenario_agriculture`)',
  utcatf: 'UTCATF (`scenario_utcatf`)',
  levier_seul: 'Levier appelé seul, hors scénario global',
}

// Source : src/levers/<levier>/methodology.md : intitulé de chaque levier
const LEVER_LABELS: Readonly<Record<LeverId, string>> = {
  fertilisation_azotee: 'fertilisation azotée',
  elevage_durable: 'élevage durable',
  batiments_machines_agricoles: 'bâtiments et machines agricoles',
  haies: 'haies',
  pratiques_stockantes: 'pratiques stockantes',
  occupation_des_sols: 'changement d’occupation des sols',
  produits_bois: 'produits bois',
  residentiel_renovation: 'rénovation',
  residentiel_changement_systeme_chauffage: 'changement de système de chauffage',
  residentiel_sobriete: 'sobriété',
  transport_personnes_sobriete_deplacements: 'sobriété des déplacements',
  transport_personnes_report_modal: 'report modal',
  transport_personnes_efficacite: 'efficacité',
  transport_personnes_electrification: 'électrification',
  transport_marchandises_sobriete_logistique: 'sobriété logistique',
  transport_marchandises_report_modal: 'report modal',
  transport_marchandises_efficacite: 'efficacité',
  transport_marchandises_electrification: 'électrification',
  dechets_mode_de_traitement: 'changement de mode de traitement',
  dechets_sobriete: 'sobriété',
  reseaux_chaleur: 'réseaux de chaleur',
}

// Source : choix de conception, non validé : intitulé des étapes du calcul hors leviers
const STEP_LABELS: Readonly<Record<'toutes' | 'inventaire' | 'projection', string>> = {
  toutes: 'toutes les étapes',
  inventaire: 'inventaire à date',
  projection: 'projection à l’horizon',
}

// Source : choix de conception, non validé : définition des valeurs de la colonne « Écart », validée avec l'équipe le 2026-12-16
const GAP_DEFINITIONS: Readonly<Record<string, string>> = {
  aucun: 'la source est celle que prévoient la documentation ou le tableur',
  'autre producteur': 'même donnée, mais d’un autre producteur',
  'autre millésime': 'même producteur, mais une autre année ou une autre édition',
  'maille différente': 'même producteur, mais pas à l’échelle prévue',
  'périmètre différent': 'même producteur, mais la donnée ne compte pas la même chose',
  'non mobilisée': 'prévue, mais pas utilisée : rien ou une saisie à la place',
  ajoutée: 'utilisée par le paquet, mais absente de la documentation et du tableur',
}

// Source : choix de conception, non validé : définition des valeurs de la colonne « Rôle »
const ROLE_DEFINITIONS: Readonly<Record<Role, string>> = {
  'donnée du territoire': 'valeur propre au territoire, lue dans un jeu ou saisie',
  'inventaire du territoire': 'émissions à date du secteur, première colonne du graphique en cascade',
  'facteur d’émission': 'émissions par unité d’activité',
  'hypothèse nationale': 'valeur nationale appliquée à tous les territoires',
  'valeur par défaut': 'valeur prise quand la collectivité ne saisit rien',
  'paramètre de la méthode': 'valeur fixée par la méthode, non modifiable',
}

// Source : data/LICENSES.md, synthèse par producteur : définition des statuts, pour une redistribution dans un paquet public
const STATUS_DEFINITIONS: Readonly<Record<LicenceStatus, string>> = {
  Ouverte: 'licence ouverte lue',
  Conditions: 'réutilisation autorisée sous conditions explicites',
  'À clarifier': 'aucune licence lisible, ou une licence ambiguë',
  Bloquant: 'conflit apparent ou autorisation nécessaire',
  'Non vérifiée': 'licence non recherchée',
  'Texte officiel': 'texte réglementaire',
}

// Source : choix de conception, non validé : un producteur bloquant se traite avant un producteur à clarifier
const STATUS_ORDER: readonly LicenceStatus[] = [
  'Bloquant',
  'À clarifier',
  'Conditions',
  'Non vérifiée',
  'Texte officiel',
  'Ouverte',
]

// Source : choix de conception, non validé : séparateur de liste dans une cellule de tableau Markdown
const CELL_LINE_BREAK = '<br>'

// Source : src/dataset-builders/sources-par-scenario/source-usage.ts, ConstantKey : le fichier et le nom d'une constante sont séparés par #
const CONSTANT_FILE_PREFIX = /^.*#/u

// Source : choix de conception, non validé : marque d'une cellule sans objet
const NOT_APPLICABLE = '—'

// Source : choix de conception, non validé : séparateur des champs du CSV, celui qu'Excel attend en français
const CSV_SEPARATOR = ';'

// Source : RFC 4180 : un guillemet dans un champ entre guillemets se double
const CSV_QUOTE = '"'

// Source : choix de conception, non validé : marque d'ordre des octets, pour qu'Excel lise le CSV en UTF-8
const BYTE_ORDER_MARK = '\uFEFF'

// Source : choix de conception, non validé : colonnes du CSV, une ligne par usage d'une donnée
const CSV_COLUMNS: readonly string[] = [
  'Scénario',
  'Étape',
  'Donnée',
  'Rôle',
  'Producteur',
  'Référence',
  'Liens',
  'Millésime des jeux',
  'Jeux de data/',
  'Constantes du code',
  'Saisie',
  'Prévu par (documentation ou tableur)',
  'Écart',
  'Pourquoi',
  'Licence',
  'Conditions de licence',
  'Source citée dans le code',
]

function isLeverStep(step: Step): step is LeverId {
  return !(step in STEP_LABELS)
}

function stepLabel(step: Step): string {
  return isLeverStep(step) ? `levier ${LEVER_LABELS[step]}` : STEP_LABELS[step]
}

function escapeCell(text: string): string {
  return text.replaceAll('|', '\\|').replaceAll('\n', ' ')
}

function producerOf({ usage, producers }: { usage: Usage; producers: SourcesInputs['producers'] }): Producer | undefined {
  return usage.source === 'saisie' || usage.source === 'aucune' ? undefined : producers[usage.source]
}

function sourceLabel({ usage, producers }: { usage: Usage; producers: SourcesInputs['producers'] }): string {
  return producerOf({ usage, producers })?.label ?? usage.source
}

function datasetsOf({ usage, datasets }: { usage: Usage; datasets: readonly DatasetSummary[] }): readonly DatasetSummary[] {
  return (usage.inPackage.datasets ?? []).flatMap((id) => datasets.filter((dataset) => dataset.id === id))
}

function constantsOf({ usage, constants }: { usage: Usage; constants: readonly SourcedConstant[] }): readonly SourcedConstant[] {
  return (usage.inPackage.constants ?? []).flatMap((key) => constants.filter((constant) => constant.key === key))
}

function whyOf(usage: Usage): string {
  return usage.gap === 'aucun' ? '' : usage.why
}

function licenceOf({ usage, producers }: { usage: Usage; producers: SourcesInputs['producers'] }): string {
  return producerOf({ usage, producers })?.status ?? NOT_APPLICABLE
}

function inPackageCell({ usage, inputs }: { usage: Usage; inputs: SourcesInputs }): string {
  const datasetLines = datasetsOf({ usage, datasets: inputs.datasets }).map(
    ({ id, vintage, retrievedOn }) => `\`data/${id}.csv\` (${vintage} ; relevé le ${retrievedOn})`,
  )
  const constantLines = constantsOf({ usage, constants: inputs.constants }).map(
    ({ file, name }) => `\`src/${file}\` : \`${name}\``,
  )
  const enteredLines = usage.inPackage.entered === undefined ? [] : [`saisie : \`${usage.inPackage.entered}\``]
  const lines = [...datasetLines, ...constantLines, ...enteredLines]
  return lines.length === 0 ? NOT_APPLICABLE : lines.join(CELL_LINE_BREAK)
}

function sourceCell({ usage, inputs }: { usage: Usage; inputs: SourcesInputs }): string {
  const links = uniq(datasetsOf({ usage, datasets: inputs.datasets }).map(({ link }) => link))
  const linkText = links.map((link) => `[lien](${link})`).join(' ')
  const label = `${sourceLabel({ usage, producers: inputs.producers })} : ${usage.reference}`
  return linkText === '' ? label : `${label} ${linkText}`
}

function usageRow({ usage, inputs }: { usage: Usage; inputs: SourcesInputs }): string {
  const cells = [
    usage.steps.map(stepLabel).join(CELL_LINE_BREAK),
    usage.data,
    usage.role,
    sourceCell({ usage, inputs }),
    inPackageCell({ usage, inputs }),
    usage.plannedBy,
    usage.gap,
    whyOf(usage),
    licenceOf({ usage, producers: inputs.producers }),
  ]
  return `| ${cells.map(escapeCell).join(' | ')} |`
}

function scenarioSection({ scenario, inputs }: { scenario: Scenario; inputs: SourcesInputs }): string {
  const rows = inputs.usages.filter((usage) => usage.scenario === scenario).map((usage) => usageRow({ usage, inputs }))
  return [
    `## ${SCENARIO_TITLES[scenario]}`,
    '',
    '| Étape | Donnée | Rôle | Source | Dans le paquet | Prévu par | Écart | Pourquoi | Licence |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rows,
  ].join('\n')
}

function definitionTable({ title, definitions }: { title: string; definitions: Readonly<Record<string, string>> }): string {
  return [
    `| ${title} | Sens |`,
    '|---|---|',
    ...Object.entries(definitions).map(([value, meaning]) => `| ${value} | ${meaning} |`),
  ].join('\n')
}

function scenariosOf({ producer, usages }: { producer: ProducerId; usages: readonly Usage[] }): string {
  return uniq(usages.filter((usage) => usage.source === producer).map((usage) => usage.scenario)).join(', ')
}

function producerEntries(producers: SourcesInputs['producers']): readonly (readonly [ProducerId, Producer])[] {
  const entries = (Object.keys(producers) as ProducerId[]).map(
    (id): readonly [ProducerId, Producer] => [id, producers[id]],
  )
  return STATUS_ORDER.flatMap((status) => entries.filter(([, producer]) => producer.status === status))
}

function producersSection(inputs: SourcesInputs): string {
  const rows = producerEntries(inputs.producers).map(
    ([id, { label, status, note }]) =>
      `| ${escapeCell(label)} | ${status} | ${escapeCell(note)} | ${scenariosOf({ producer: id, usages: inputs.usages })} |`,
  )
  return [
    '## Producteurs et licences',
    '',
    '| Producteur | Statut | Conditions lues | Scénarios |',
    '|---|---|---|---|',
    ...rows,
  ].join('\n')
}

function requestsSection(inputs: SourcesInputs): string {
  const rows = producerEntries(inputs.producers).flatMap(([, { label, status, request }]) =>
    request === undefined ? [] : [`| ${escapeCell(label)} | ${status} | ${escapeCell(request.action)} | ${request.to} |`],
  )
  return [
    '## Ce qui bloque ou reste à demander',
    '',
    '| Producteur | Statut | Action | À qui |',
    '|---|---|---|---|',
    ...rows,
  ].join('\n')
}

function constantsWithoutDataSection(inputs: SourcesInputs): string {
  const rows = inputs.constantsWithoutData.map(
    ({ reason, constants }) =>
      `| ${reason} | ${constants.map((key) => `\`${key.replace(CONSTANT_FILE_PREFIX, '')}\``).join(', ')} |`,
  )
  return [
    '## Constantes sourcées qui ne sont pas des données',
    '',
    'Ces constantes citent un document dans leur commentaire « // Source : », mais n’apportent aucune donnée au calcul. Elles sont listées pour que la liste ci-dessus soit vérifiablement complète.',
    '',
    '| Raison | Constantes |',
    '|---|---|',
    ...rows,
  ].join('\n')
}

function scenarioOrder(inputs: SourcesInputs): readonly Scenario[] {
  return uniq(inputs.usages.map((usage) => usage.scenario))
}

function buildSourcesMarkdown(inputs: SourcesInputs): string {
  return [
    '# Sources de données par scénario',
    '',
    'Fichier généré par `pnpm build:sources` depuis `src/dataset-builders/sources-par-scenario/` : ne pas le modifier à la main. Le même contenu, une ligne par usage, est dans `docs/sources-par-scenario.csv`, à ouvrir dans un tableur.',
    '',
    'Une ligne dit, pour un scénario et une étape du calcul, quelle donnée est lue, d’où elle vient, où elle est dans le paquet, ce que prévoyaient la documentation fonctionnelle (juin 2026) ou le tableur PlanET V1, et pourquoi le paquet s’en écarte. Un test vérifie que chaque jeu de `data/` et chaque constante qui cite une source externe y figurent. Le détail des licences, fichier par fichier, est dans `data/LICENSES.md`.',
    '',
    '## Légende',
    '',
    definitionTable({ title: 'Rôle', definitions: ROLE_DEFINITIONS }),
    '',
    definitionTable({ title: 'Écart', definitions: GAP_DEFINITIONS }),
    '',
    definitionTable({ title: 'Licence', definitions: STATUS_DEFINITIONS }),
    '',
    ...scenarioOrder(inputs).flatMap((scenario) => [scenarioSection({ scenario, inputs }), '']),
    producersSection(inputs),
    '',
    requestsSection(inputs),
    '',
    constantsWithoutDataSection(inputs),
    '',
  ].join('\n')
}

function quoteCsvField(text: string): string {
  return `${CSV_QUOTE}${text.replaceAll(CSV_QUOTE, `${CSV_QUOTE}${CSV_QUOTE}`)}${CSV_QUOTE}`
}

function csvRow({ usage, inputs }: { usage: Usage; inputs: SourcesInputs }): readonly string[] {
  const usedDatasets = datasetsOf({ usage, datasets: inputs.datasets })
  const usedConstants = constantsOf({ usage, constants: inputs.constants })
  return [
    SCENARIO_TITLES[usage.scenario],
    usage.steps.map(stepLabel).join(' ; '),
    usage.data,
    usage.role,
    sourceLabel({ usage, producers: inputs.producers }),
    usage.reference,
    uniq(usedDatasets.map(({ link }) => link)).join(' '),
    uniq(usedDatasets.map(({ vintage }) => vintage)).join(' ; '),
    usedDatasets.map(({ id }) => `data/${id}.csv`).join(' ; '),
    usedConstants.map(({ file, name }) => `src/${file} : ${name}`).join(' ; '),
    usage.inPackage.entered ?? '',
    usage.plannedBy,
    usage.gap,
    whyOf(usage),
    licenceOf({ usage, producers: inputs.producers }),
    producerOf({ usage, producers: inputs.producers })?.note ?? '',
    usedConstants.map(({ name, source }) => `${name} : ${source}`).join(' | '),
  ]
}

function buildSourcesCsv(inputs: SourcesInputs): string {
  const lines = [CSV_COLUMNS, ...inputs.usages.map((usage) => csvRow({ usage, inputs }))].map((fields) =>
    fields.map(quoteCsvField).join(CSV_SEPARATOR),
  )
  return `${BYTE_ORDER_MARK}${lines.join('\n')}\n`
}

export { buildSourcesCsv, buildSourcesMarkdown }
export type { SourcesInputs }
