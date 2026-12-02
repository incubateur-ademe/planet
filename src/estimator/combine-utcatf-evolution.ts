import type BigNumber from 'bignumber.js'
import { Result, ok } from 'neverthrow'
import { readForestTrajectories } from '../application/data/snbc3-foret/read-forest-trajectories.ts'
import {
  readNationalForestHectares,
  readStructuralOccupation,
} from '../application/data/occupation-des-sols/read-structural-occupation.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import { sum, toBig } from '../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../domain/data-source.ts'
import type { Level, Territory } from '../domain/territory.ts'
import {
  calculateArtificialisationEmissionFactor,
  calculateForestSinkDecline,
  calculateGrasslandConversionEmissionFactor,
  calculateHedgeRemovalEmissions,
  calculateNationalSinkDecline,
  calculateWetlandDestructionEmissionFactor,
} from '../domain/utcatf-evolution.ts'
import { toOutput } from './chain-stages.ts'
import type { StructuralEvolution } from './combination.ts'
import { DEFAULT_REFERENCE_YEAR, type ScenarioUtcatfRequest } from './scenario-utcatf-request.ts'

type UtcatfProjection = NonNullable<ScenarioUtcatfRequest['parameters']['projection']>

// Source : choix de conception, non validé : un rythme non saisi vaut 0
const NO_RATE: BigNumber = toBig('0')

// Source : choix de conception, non validé : sans saisie, les nouvelles forêts valent 0 tCO2e par an, la SNBC3 ne donnant que leurs surfaces
const NO_NEW_FORESTS: BigNumber = toBig('0')

// Source : choix de conception, non validé : hypothèse annoncée de la chute du puits forestier, avec sa source SNBC3 et sa limite
const FOREST_SINK_ASSUMPTION = {
  value: 'chute nette du puits forestier = (puits de l’horizon − puits de la référence) − (hausse des prélèvements) − nouvelles forêts, ramenée au territoire par sa part de la forêt nationale',
  source:
    'Hypothèses de la SNBC3 (run 3), feuille UTCATF : émissions des forêts hors sols et prélèvements, interpolés linéairement entre deux années données ; documentation fonctionnelle PlanET (juin 2026), 8.2.7 et feuille SG UTCATF : la chute du puits forestier est prise hors nouvelles forêts, et la hausse des prélèvements, déjà comptée par le levier produits_bois, est déduite',
  limit:
    'Les nouvelles forêts valent 0 sauf saisie : la SNBC3 en donne les surfaces, pas un puits en tCO2e par an. La forêt nationale est la somme des forêts de ALDO des 13 régions métropolitaines, et la chute est répartie au prorata de la surface de forêt, sans tenir compte de l’âge ni de l’essence des peuplements ; écart au tableur : la feuille SG UTCATF multiplie la chute du puits, nouvelles forêts déduites, par les années entre la référence et l’horizon, le paquet garde le flux annuel de l’année d’horizon, comme la documentation (8.2.7 : « exprimée directement en CO2/an »)',
} as const

// Source : choix de conception, non validé : hypothèse annoncée du type de sol artificialisé
const ARTIFICIAL_SOIL_ASSUMPTION = {
  value: 'sols artificiels imperméabilisés',
  source:
    'ALDO Flux 2 : le sol artificialisé de la documentation (8.2.7) est lu comme le sol artificiel imperméabilisé, l’un des trois types d’ALDO ; facteur moyen des conversions de la culture, des prairies et des forêts du territoire vers ce sol, pondéré par leurs surfaces',
  limit:
    'Vers un sol artificiel arbustif ou arboré, les émissions seraient plus faibles : le choix est conservateur. Les facteurs d’ALDO sont des flux annuels sur 20 ans, multipliés par la surface cumulée convertie (rythme × années)',
} as const

// Source : choix de conception, non validé : hypothèse annoncée de la destruction de zones humides
const WETLAND_ASSUMPTION = {
  value: 'part culture à 0',
  source:
    'Feuille SG UTCATF du tableur PlanET, forme « émises par la destruction de Zones Humides » : facteurs zones humides vers prairie et vers culture pondérés par les surfaces de prairie et de culture ÷ leur total ; ALDO Flux 2 ne donne pas de conversion des zones humides vers les cultures : sa part compte 0, la surface de culture reste au dénominateur',
  limit:
    'La destruction de zones humides est sous-estimée : la part du passage en culture ne compte aucune émission, d’autant plus que le territoire a de cultures par rapport à ses prairies',
} as const

// Source : choix de conception, non validé : hypothèse annoncée de la cinétique de l'arrachage des haies
const HEDGE_ASSUMPTION = {
  value: 'flux annuel de l’année d’horizon : km arrachés par an × min(années, 20) × 100 tC par km × 44 ÷ 12 ÷ 20',
  source:
    'Documentation fonctionnelle PlanET (juin 2026), 7.7 : bilan d’émissions annuelles sur les flux, non sur les stocks ; 8.2.7 : 100 tC par km de haie, × 44/12, « à linéariser sur 20 ans » ; feuille SG UTCATF du tableur PlanET, forme « émissions par l’arrachage des haies » : rythme × FE × 44/12 × facteur à 20 ans ÷ 20, flux d’une année d’arrachage ; ADEME, Stocks de bois et de carbone dans les haies bocagères françaises, p. 41',
  limit:
    'La forme du tableur ne multiplie pas par les années : le paquet compte les haies arrachées depuis l’année de référence qui déstockent encore à l’horizon, au plus 20 années, pour donner le flux de l’année d’horizon comme les autres tendances (écart au tableur, à confirmer). Le facteur à 20 ans n’a pas de valeur écrite dans le tableur : 100 % retenu. Sans stock cible après arrachage. Les km arrachés ne doivent pas être déjà déduits des km nets du levier haies, sous peine de double compte',
} as const

// Source : choix de conception, non validé : hypothèse annoncée de la chute nationale du puits forestier saisie, qui remplace celle de la SNBC3
const ENTERED_FOREST_SINK_ASSUMPTION = {
  value: 'chute nationale du puits forestier saisie, hors nouvelles forêts, ramenée au territoire par sa part de la forêt nationale',
  source:
    'Valeur saisie dans chutePuitsForestierNationaleTonnesCo2eParAn, qui remplace la chute nette de la SNBC3 (run 3, feuille UTCATF) ; feuille SG UTCATF du tableur PlanET : (chute du puits forestier national − nouvelles forêts) × surface de forêt du territoire ÷ nationale',
  limit:
    'La hausse des prélèvements du levier produits_bois doit être déjà déduite de la valeur saisie pour ne pas être comptée deux fois ; la répartition au prorata de la surface de forêt ne tient pas compte de l’âge ni de l’essence des peuplements ; écart au tableur : la feuille SG UTCATF multiplie la chute du puits, nouvelles forêts déduites, par les années entre la référence et l’horizon, le paquet garde le flux annuel de l’année d’horizon, comme la documentation (8.2.7 : « exprimée directement en CO2/an »)',
} as const

function readNationalSinkDecline({
  dataSource,
  referenceYear,
  horizonYear,
  entered,
}: {
  dataSource: DataSource
  referenceYear: BigNumber
  horizonYear: BigNumber
  entered: BigNumber | undefined
}): Result<BigNumber, DataSourceError> {
  if (entered !== undefined) return ok(entered)
  return readForestTrajectories({ dataSource, referenceYear, horizonYear }).map(calculateNationalSinkDecline)
}

function toEmissionTonnes(value: BigNumber): string {
  return toOutput(value)
}

function combineUtcatfEvolution({
  dataSource,
  territory,
  projection,
  reduction,
}: {
  dataSource: DataSource
  territory: Territory<Level>
  projection: UtcatfProjection
  reduction: BigNumber
}): Result<{ evolution: StructuralEvolution; appliedAssumptions: AppliedAssumptions }, DataSourceError> {
  const referenceYear = projection.anneeReference ?? DEFAULT_REFERENCE_YEAR
  const horizonYear = projection.anneeHorizon
  return Result.combine([
    readStructuralOccupation({ dataSource, territory }),
    readNationalForestHectares(dataSource),
    readNationalSinkDecline({ dataSource, referenceYear, horizonYear, entered: projection.chutePuitsForestierNationaleTonnesCo2eParAn }),
  ]).map(([occupation, nationalForestHectares, nationalDecline]) => {
    const years = horizonYear.minus(referenceYear)
    const { areas, factors } = occupation
    const artificialisationFactor = calculateArtificialisationEmissionFactor({ areas, factors })
    const wetlandFactor = calculateWetlandDestructionEmissionFactor({ areas, factors })
    const grasslandFactor = calculateGrasslandConversionEmissionFactor({ areas, factors })
    const emissionsOf = ({ rate, factor }: { rate: BigNumber | undefined; factor: BigNumber }): BigNumber => {
      const cumulatedHectares = (rate ?? NO_RATE).times(years)
      return cumulatedHectares.times(factor)
    }
    const hedgeRemoval = calculateHedgeRemovalEmissions({
      removedKilometresPerYear: projection.kilometresHaiesArrachesParAn ?? NO_RATE,
      years,
    })
    const artificialisation = emissionsOf({ rate: projection.hectaresArtificialisesParAn, factor: artificialisationFactor })
    const artificialisationAvoided = emissionsOf({
      rate: projection.hectaresArtificialisationEviteeParAn,
      factor: artificialisationFactor,
    }).negated()
    const wetlandDestruction = emissionsOf({ rate: projection.hectaresZonesHumidesDetruitesParAn, factor: wetlandFactor })
    const wetlandDestructionAvoided = emissionsOf({
      rate: projection.hectaresDestructionZonesHumidesEviteeParAn,
      factor: wetlandFactor,
    }).negated()
    const grasslandConversion = emissionsOf({ rate: projection.hectaresPrairiesRetourneesParAn, factor: grasslandFactor })
    const grasslandPreservation = emissionsOf({
      rate: projection.hectaresPrairiesPreserveesParAn,
      factor: grasslandFactor,
    }).negated()
    const forestSinkDecline = calculateForestSinkDecline({
      nationalDecline,
      newForests: projection.tonnesCo2eNouvellesForetsParAn ?? NO_NEW_FORESTS,
      territoryForestHectares: occupation.forestHectares,
      nationalForestHectares,
    })
    const netEmissions = sum([
      hedgeRemoval,
      artificialisation,
      artificialisationAvoided,
      wetlandDestruction,
      wetlandDestructionAvoided,
      grasslandConversion,
      grasslandPreservation,
      forestSinkDecline,
    ])
    return {
      evolution: {
        referenceYear: referenceYear.toFixed(),
        horizonYear: horizonYear.toFixed(),
        emissions: {
          hedgeRemoval: toEmissionTonnes(hedgeRemoval),
          artificialisation: toEmissionTonnes(artificialisation),
          artificialisationAvoided: toEmissionTonnes(artificialisationAvoided),
          wetlandDestruction: toEmissionTonnes(wetlandDestruction),
          wetlandDestructionAvoided: toEmissionTonnes(wetlandDestructionAvoided),
          grasslandConversion: toEmissionTonnes(grasslandConversion),
          grasslandPreservation: toEmissionTonnes(grasslandPreservation),
          forestSinkDecline: toEmissionTonnes(forestSinkDecline),
        },
        netEmissions: toEmissionTonnes(netEmissions),
        netBalance: toOutput(reduction.minus(netEmissions)),
      },
      appliedAssumptions: {
        forestSinkDecline:
          projection.chutePuitsForestierNationaleTonnesCo2eParAn === undefined
            ? FOREST_SINK_ASSUMPTION
            : ENTERED_FOREST_SINK_ASSUMPTION,
        artificialSoilType: ARTIFICIAL_SOIL_ASSUMPTION,
        wetlandToCropland: WETLAND_ASSUMPTION,
        hedgeRemovalKinetics: HEDGE_ASSUMPTION,
      },
    }
  })
}

export { combineUtcatfEvolution }
