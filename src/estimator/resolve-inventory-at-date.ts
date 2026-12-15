import type BigNumber from 'bignumber.js'
import { Result, ok } from 'neverthrow'
import { readCitepaInventory, type CitepaSector } from '../application/data/citepa-inventaire/read-citepa-inventory.ts'
import { readOrecInventory, type OrecSector } from '../application/data/orec-bouquet/read-orec-inventory.ts'
import { readTransportEmissions } from '../application/data/snbc3-emissions-transport/read-transport-emissions.ts'
import { sum, toBig } from '../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../domain/data-source.ts'
import type { Level, Territory } from '../domain/territory.ts'
import type { AgricultureInventaireADate, InventaireADate, ResolvedInventory, UtcatfInventaireADate } from './inventory-at-date.ts'

type TransportMode = 'passenger' | 'freight'

type ReadSource = Exclude<InventaireADate['source'], 'saisie'>

// Source : documentation fonctionnelle PlanET (juin 2026), 6.3 : « L'inventaire à date est l'inventaire territorial réalisé par l'observatoire ou agence locale » ; tableur PlanET, feuille Synthèse, B8 : « peut être renseigné par la collectivité »
const ENTERED_DESCRIPTION =
  'Valeur saisie, tirée de l’inventaire territorial de l’observatoire ou de l’agence locale (documentation fonctionnelle PlanET, juin 2026, 6.3 ; feuille Synthèse du tableur, B8)'

// Source : choix de conception, non validé : limite annoncée d'un inventaire saisi
const ENTERED_LIMIT = 'Sa source et son année sont celles de la collectivité'

// Source : documentation fonctionnelle PlanET (juin 2026), fonctionnalités attendues : « charger son inventaire issu de l'IGT du CITEPA (réalisé en 2023 sur le millésime 2021) » ; jeu citepa-inventaire
const CITEPA_DESCRIPTION =
  'Inventaire territorialisé du CITEPA (IGT, édition 2023), année 2021, publié par Ecolab sur data.gouv.fr (documentation fonctionnelle PlanET, juin 2026, fonctionnalités attendues)'

// Source : inventaire territorialisé du CITEPA, édition 2023 : année de l'inventaire (jeu citepa-inventaire)
const CITEPA_INVENTORY_YEAR = '2021'

// Source : documentation fonctionnelle PlanET (juin 2026), 5.1 et 6.3 : l'IGT décompose l'inventaire national par clés de répartition, et « n'a pas de vocation à être répété de façon pérenne »
const CITEPA_LIMIT =
  'Inventaire de 2021, sans édition plus récente prévue : il ne reflète pas les évolutions depuis. C’est l’inventaire national réparti entre communes, que le CITEPA présente comme des ordres de grandeur, moins précis qu’un inventaire régional'

// Source : documentation fonctionnelle PlanET (juin 2026), fonctionnalités attendues : « Par défaut proposer l'inventaire issu du bouquet Energie-Climat des OREC » ; jeu orec-bouquet
const OREC_DESCRIPTION =
  'Bouquet d’indicateurs communs Énergie-Climat des observatoires régionaux de l’énergie et du climat (v2.5, data.gouv.fr ; documentation fonctionnelle PlanET, juin 2026, fonctionnalités attendues), dernière année publiée'

// Source : choix de conception, non validé : limite annoncée d'un inventaire lu dans le bouquet des observatoires
const OREC_LIMIT =
  'Chaque observatoire construit son inventaire selon sa méthode : le contenu d’un secteur et l’année varient d’une région à l’autre, et une année provisoire peut être révisée. Les écarts avec le CITEPA sont parfois forts (déchets notamment)'

// Source : choix de conception, non validé : annonce de la bascule sur le CITEPA quand le bouquet ne publie pas le secteur pour l'EPCI
const OREC_FALLBACK = 'Le bouquet des observatoires régionaux n’en publie pas pour cet EPCI de 2021 à 2024 : repli sur l’'

// Source : choix de conception, non validé : limite annoncée de la part du transport attribuée aux personnes ou aux marchandises
const TRANSPORT_SPLIT_LIMIT =
  'L’inventaire ne sépare pas les personnes des marchandises : une part s’applique au secteur Transports, qui comprend aussi le ferroviaire, le fluvial et l’aérien intérieur, absents des leviers et répartis dans le hors périmètre des deux scénarios'

// Source : jeu snbc3-emissions-transport : sous-secteurs du transport de personnes de la SNBC3 (voitures domicile-travail et autres motifs, bus et cars, deux-roues)
const PASSENGER_CATEGORIES = ['voitures_domicile_travail', 'voitures_autres_motifs', 'bus_cars', 'deux_roues'] as const

// Source : jeu snbc3-emissions-transport : sous-secteurs du transport de marchandises de la SNBC3 (véhicules utilitaires légers, poids lourds, non routier)
const FREIGHT_CATEGORIES = ['vul', 'poids_lourds', 'non_routier'] as const

// Source : choix de conception, non validé : la part nationale annoncée en pourcentage à deux décimales
const PERCENT_DECIMALS = 2

// Source : élément neutre de la soustraction « 1 − part des personnes », la part des marchandises
const ONE: BigNumber = toBig('1')

// Source : conversion d'une part en pourcentage
const HUNDRED: BigNumber = toBig('100')

function enteredInventory(emissions: BigNumber): ResolvedInventory {
  return { emissions, source: 'saisie', description: ENTERED_DESCRIPTION, limit: ENTERED_LIMIT }
}

function readCitepaSector({
  dataSource,
  territory,
  sector,
}: {
  dataSource: DataSource
  territory: Territory<Level>
  sector: CitepaSector
}): Result<ResolvedInventory, DataSourceError> {
  return readCitepaInventory({ dataSource, territory, sector }).map((emissions): ResolvedInventory => ({
    emissions,
    source: 'citepa',
    year: CITEPA_INVENTORY_YEAR,
    description: `${CITEPA_DESCRIPTION}, secteur ${sector}`,
    limit: CITEPA_LIMIT,
  }))
}

function readSectorInventory({
  dataSource,
  territory,
  source,
  sector,
}: {
  dataSource: DataSource
  territory: Territory<Level>
  source: ReadSource
  sector: OrecSector
}): Result<ResolvedInventory, DataSourceError> {
  if (source === 'citepa') return readCitepaSector({ dataSource, territory, sector })
  return readOrecInventory({ dataSource, territory, sector }).andThen((found) =>
    found === undefined
      ? readCitepaSector({ dataSource, territory, sector }).map(
          (fallback): ResolvedInventory => ({
            ...fallback,
            fallback: true,
            description: `${OREC_FALLBACK}${fallback.description}`,
          }),
        )
      : ok<ResolvedInventory, DataSourceError>({
          emissions: found.emissions,
          source: 'observatoires',
          year: found.year,
          description: `${OREC_DESCRIPTION} : ${found.observatory}, ${found.year}, statut ${found.status}, secteur ${sector}`,
          limit: OREC_LIMIT,
        }),
  )
}

function resolveInventoryAtDate({
  dataSource,
  territory,
  inventaireADate,
  sector,
}: {
  dataSource: DataSource
  territory: Territory<Level>
  inventaireADate: InventaireADate | undefined
  sector: Exclude<OrecSector, 'transports'>
}): Result<ResolvedInventory | undefined, DataSourceError> {
  if (inventaireADate === undefined) return ok(undefined)
  if (inventaireADate.source === 'saisie') return ok(enteredInventory(inventaireADate.emissions))
  return readSectorInventory({ dataSource, territory, source: inventaireADate.source, sector })
}

function readPassengerShare({
  dataSource,
  enteredShare,
}: {
  dataSource: DataSource
  enteredShare: BigNumber | undefined
}): Result<{ share: BigNumber; detail: string }, DataSourceError> {
  if (enteredShare !== undefined) return ok({ share: enteredShare, detail: `part des personnes saisie, ${enteredShare.toFixed()}` })
  return readTransportEmissions({ dataSource, categories: [...PASSENGER_CATEGORIES, ...FREIGHT_CATEGORIES] }).map(
    (national) => {
      const passenger = sum(PASSENGER_CATEGORIES.map((category) => national[category]))
      const total = sum([passenger, ...FREIGHT_CATEGORIES.map((category) => national[category])])
      const share = passenger.dividedBy(total)
      const percentage = share.times(HUNDRED)
      const percent = percentage.toFixed(PERCENT_DECIMALS).replace('.', ',')
      return { share, detail: `part nationale des personnes dans les émissions du transport de la SNBC3 en 2023, ${percent} %` }
    },
  )
}

function resolveTransportInventoryAtDate({
  dataSource,
  territory,
  inventaireADate,
  mode,
}: {
  dataSource: DataSource
  territory: Territory<Level>
  inventaireADate: InventaireADate | undefined
  mode: TransportMode
}): Result<ResolvedInventory | undefined, DataSourceError> {
  if (inventaireADate === undefined) return ok(undefined)
  if (inventaireADate.source === 'saisie') return ok(enteredInventory(inventaireADate.emissions))
  const enteredShare = 'partTransportPersonnes' in inventaireADate ? inventaireADate.partTransportPersonnes : undefined
  return Result.combine([
    readSectorInventory({ dataSource, territory, source: inventaireADate.source, sector: 'transports' }),
    readPassengerShare({ dataSource, enteredShare }),
  ]).map(([transport, { share, detail }]) => {
    const modeShare = mode === 'passenger' ? share : ONE.minus(share)
    return {
      ...transport,
      emissions: transport.emissions.times(modeShare),
      description: `${transport.description}, ${mode === 'passenger' ? 'personnes' : 'marchandises'} : ${detail}`,
      limit: `${transport.limit}. ${TRANSPORT_SPLIT_LIMIT}`,
    }
  })
}

function resolveAgricultureInventoryAtDate({
  dataSource,
  territory,
  inventaireADate,
}: {
  dataSource: DataSource
  territory: Territory<Level>
  inventaireADate: AgricultureInventaireADate | undefined
}): Result<ResolvedInventory | undefined, DataSourceError> {
  if (inventaireADate === undefined) return ok(undefined)
  if (inventaireADate.source === 'saisie') return ok(enteredInventory(inventaireADate.emissions))
  return readCitepaSector({ dataSource, territory, sector: 'agriculture' })
}

function resolveUtcatfInventoryAtDate(inventaireADate: UtcatfInventaireADate | undefined): ResolvedInventory | undefined {
  return inventaireADate === undefined ? undefined : enteredInventory(inventaireADate.emissions)
}

export {
  resolveAgricultureInventoryAtDate,
  resolveInventoryAtDate,
  resolveTransportInventoryAtDate,
  resolveUtcatfInventoryAtDate,
}
