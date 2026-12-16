import type { LeverId } from '../../domain/lever-registry.ts'

type Scenario = 'personnes' | 'marchandises' | 'residentiel' | 'dechets' | 'agriculture' | 'utcatf' | 'levier_seul'

type Step = 'toutes' | 'inventaire' | 'projection' | LeverId

type Role =
  | 'donnée du territoire'
  | 'inventaire du territoire'
  | 'facteur d’émission'
  | 'hypothèse nationale'
  | 'valeur par défaut'
  | 'paramètre de la méthode'

type LicenceStatus = 'Ouverte' | 'Conditions' | 'À clarifier' | 'Bloquant' | 'Non vérifiée' | 'Texte officiel'

type Producer = {
  readonly label: string
  readonly status: LicenceStatus
  readonly note: string
  readonly request?: { readonly action: string; readonly to: string }
}

type ConstantKey = `${string}#${string}`

type InPackage = {
  readonly datasets?: readonly string[]
  readonly constants?: readonly ConstantKey[]
  readonly entered?: string
}

type Gap =
  | 'autre producteur'
  | 'autre millésime'
  | 'maille différente'
  | 'périmètre différent'
  | 'non mobilisée'
  | 'ajoutée'

type GapDetail = { readonly gap: 'aucun' } | { readonly gap: Gap; readonly why: string }

type SourceUsage<ProducerId extends string> = {
  readonly scenario: Scenario
  readonly steps: readonly Step[]
  readonly data: string
  readonly role: Role
  readonly source: ProducerId | 'saisie' | 'aucune'
  readonly reference: string
  readonly inPackage: InPackage
  readonly plannedBy: string
} & GapDetail

type ConstantsWithoutData = {
  readonly reason: string
  readonly constants: readonly ConstantKey[]
}

export type {
  ConstantKey,
  ConstantsWithoutData,
  Gap,
  GapDetail,
  InPackage,
  LicenceStatus,
  Producer,
  Role,
  Scenario,
  SourceUsage,
  Step,
}
