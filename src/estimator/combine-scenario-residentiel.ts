import { Result, ok } from 'neverthrow'
import { getResidentialInputs } from '../application/residential-consumption/get-residential-inputs.ts'
import { readHousingSurfaces } from '../application/residential-consumption/read-housing-surfaces.ts'
import { computedStatusOf } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import type BigNumber from 'bignumber.js'
import { toBig } from '../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../domain/data-source.ts'
import type { LeverLimit } from '../domain/lever-limits.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import { createResidentialState } from '../domain/residential-energy.ts'
import { quantity } from '../domain/units.ts'
import { toChangementSystemeAssumptions } from '../levers/residentiel-changement-systeme-chauffage/index.ts'
import { toRenovationAssumptions } from '../levers/residentiel-renovation/index.ts'
import { toConsumptionReductionAssumption } from '../levers/residentiel-sobriete/index.ts'
import { combineResidentialLevers } from './combine-residential-levers.ts'
import { readDefaultGasDecarbonation, toDefaultGasAssumption } from './default-gas-decarbonation.ts'
import { toOutOfScopeAssumptions } from './out-of-scope-assumption.ts'
import type { ScenarioOutcome } from './combination.ts'
import type { ScenarioResidentielRequest } from './scenario-residentiel-request.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

// Source : choix de conception, non validé : les leviers du scénario Résidentiel, dont le niveau du territoire doit être calculé pour que le scénario le soit
const SCENARIO_RESIDENTIEL_LEVERS: readonly LeverId[] = [
  'residentiel_renovation',
  'residentiel_changement_systeme_chauffage',
  'residentiel_sobriete',
]

// Source : feuille SG Résidentiel du tableur PlanET, ligne 253 : sans densification saisie, la surface par habitant reste constante
const NO_DENSIFICATION = quantity<'RelativeChange'>('0')

// Source : choix de conception, non validé : la rénovation et le changement de système annoncent la même hypothèse nationalHeatingShares avec des textes différents ; celle de la rénovation prend ce nom quand les deux leviers sont demandés
const RENOVATION_NATIONAL_HEATING_SHARES = 'renovationNationalHeatingShares'

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.2 et feuille `SG Résidentiel` : les consommations suivent l'évolution de la surface habitée, de la population et de la densification de l'habitat, des facteurs d'émission (mix électrique, mix gazier, réseaux de chaleur) et de l'effet rebond
const POPULATION_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population, à la densification et aux évolutions saisies',
  effect:
    'Le résultat projeté suit la surface habitée, qui croise l’évolution de la population et la densification de l’habitat des résidents et des nouveaux habitants, toutes les consommations variant comme elle, puis les baisses de facteur d’émission de l’électricité, du gaz et des réseaux de chaleur et l’effet rebond saisis ; ceux qui ne sont pas saisis et les bâtiments neufs ne sont pas projetés, et le hors périmètre ne l’est que s’il est saisi (emissionsHorsPerimetre)',
}

// Source : feuille SG Résidentiel du tableur PlanET, ligne 270 : « il a été choisi de considérer que ces émissions sont proportionnelles à la population » ; émissions hors périmètre après évolution = émissions initiales × (1 + évolution de la population)
const OUT_OF_SCOPE_SOURCE =
  'Valeur saisie : émissions résidentielles de l’inventaire hors du périmètre des leviers (fuites de gaz fluorés, produits d’entretien, compost) ; feuille SG Résidentiel, « Identification et variation du hors périmètre » : proportionnelles à la population'

// Source : choix de conception, non validé : limite annoncée du hors périmètre saisi du résidentiel
const OUT_OF_SCOPE_LIMIT =
  'Suit la seule population, pas la densification ni les mix énergétiques, comme le tableur'

// Source : choix de conception, non validé : source annoncée des baisses de facteur d'émission saisies de la projection résidentielle
function MIX_SOURCE(block: string, how: string): string {
  return `Valeur saisie : feuille SG Résidentiel, bloc « ${block} » ; documentation fonctionnelle PlanET (juin 2026), 8.1.4 ; ${how}`
}

// Source : choix de conception, non validé : limite annoncée de la décarbonation de l'électricité saisie de la projection résidentielle
const ELECTRICITY_LIMIT =
  'Valeur saisie par la collectivité, sans valeur par défaut : la série du mix électrique, calculée par le CITEPA sur le mix de la SNBC, n’est pas publiée'

// Source : choix de conception, non validé : limite annoncée du mix gazier saisi, qui remplace la valeur par défaut
const ENTERED_GAS_LIMIT =
  'Valeur saisie par la collectivité, qui remplace la valeur par défaut de la SNBC3 (part de biométhane du réseau de gaz)'

// Source : choix de conception, non validé : limite annoncée de la baisse du facteur des réseaux de chaleur saisie
const HEAT_LIMIT =
  'Valeur saisie par la collectivité, sans valeur par défaut : le tableur la rattache au levier de décarbonation des réseaux de chaleur, qui dépend du territoire'

function toProjectionAssumptions({
  projection,
  defaultGasShare,
}: {
  projection: ScenarioResidentielRequest['parameters']['projection']
  defaultGasShare: BigNumber
}): AppliedAssumptions {
  if (projection === undefined) return {}
  const { densificationResidents, densificationNouveauxArrivants } = projection
  const residentDensification = densificationResidents ?? NO_DENSIFICATION
  const newcomerDensification = densificationNouveauxArrivants ?? residentDensification
  const surfaceAssumption =
    densificationResidents === undefined && densificationNouveauxArrivants === undefined
      ? {}
      : {
          housingDensification: {
            value: `résidents ${residentDensification.toFixed()}, nouveaux habitants ${newcomerDensification.toFixed()}`,
            source:
              'Valeur saisie : feuille SG Résidentiel, « Evolution de la surface habitée » (E250:J252) : surface par habitant future = actuelle ÷ (1 + densification) ; population en hausse : population initiale × surface par résident + nouveaux habitants × surface par nouvel habitant ; en baisse : population future × surface par résident. La densification des nouveaux habitants vaut celle des résidents si elle n’est pas saisie (ligne 253 : « Les deux valeurs peuvent être prises égales par défaut »)',
            limit:
              'Toutes les consommations varient comme la surface habitée : la part du chauffage, de l’eau chaude et des usages spécifiques qui ne dépend pas de la surface n’est pas distinguée. Quand la surface augmente, le tableur ajoute les logements neufs au niveau RE2020, que le paquet ignore : les m² nouveaux prennent l’intensité du parc existant et les émissions projetées sont surestimées',
          },
        }
  const { decarbonationElectricite, decarbonationGaz, reductionFacteurChaleur, effetRebond } = projection
  const gasShare = decarbonationGaz ?? defaultGasShare
  const mixAssumptions = {
    ...(decarbonationElectricite === undefined
      ? {}
      : {
          electricityDecarbonation: {
            value: decarbonationElectricite.toFixed(),
            source: MIX_SOURCE('Evolution du mix électrique', 'baisse du facteur d’émission de l’électricité à l’année d’horizon par rapport à 2023'),
            limit: ELECTRICITY_LIMIT,
          },
        }),
    gasDecarbonation:
      decarbonationGaz === undefined
        ? toDefaultGasAssumption({ share: gasShare, sheet: 'SG Résidentiel' })
        : {
            value: gasShare.toFixed(),
            source: MIX_SOURCE('Evolution du mix gazier', 'baisse du facteur d’émission du gaz à l’année d’horizon par rapport à 2023, appliquée directement au facteur sans passer par la part de biogaz'),
            limit: ENTERED_GAS_LIMIT,
          },
    ...(reductionFacteurChaleur === undefined
      ? {}
      : {
          heatDecarbonation: {
            value: reductionFacteurChaleur.toFixed(),
            source: MIX_SOURCE('Levier décarbonation des réseaux de chaleur', 'pourcentage de réduction du facteur d’émission moyen des réseaux du territoire'),
            limit: HEAT_LIMIT,
          },
        }),
    ...(effetRebond === undefined
      ? {}
      : {
          reboundEffect: {
            value: effetRebond.toFixed(),
            source:
              'Valeur saisie : feuille SG Résidentiel, « % d’augmentation de la consommation par effet rebond » (consommation des logements après rénovation), calculé sur la consommation des leviers, avant mise à l’échelle de la surface (« C effet rebond = C leviers × % ») ; documentation fonctionnelle PlanET (juin 2026), 4.3.2 : l’effet rebond est une hypothèse d’évolution du territoire',
            limit:
              'Appliqué à toute la consommation restante après les leviers, et non aux seuls logements rénovés, que le paquet ne distingue pas après la chaîne des leviers',
          },
        }),
  }
  return {
    ...toOutOfScopeAssumptions({
      emissions: projection.emissionsHorsPerimetre,
      source: OUT_OF_SCOPE_SOURCE,
      limit: OUT_OF_SCOPE_LIMIT,
    }),
    ...mixAssumptions,
    populationEvolution: {
      value: projection.evolutionPopulation.toFixed(),
      source:
        'Valeur saisie : documentation fonctionnelle PlanET (juin 2026), 8.1.3 et 8.2.2, propose par défaut l’évolution de la population selon l’Insee, absente du paquet',
      limit:
        'La consommation d’un territoire ne suit pas exactement sa population : la surface habitée dépend aussi de la construction et de la démolition de logements',
    },
    ...surfaceAssumption,
  }
}

function toResidentielAssumptions({
  parameters,
  defaultGasShare,
}: {
  parameters: ScenarioResidentielRequest['parameters']
  defaultGasShare: BigNumber
}): AppliedAssumptions {
  const { renovation, changementSystemeChauffage, sobriete } = parameters
  const changementAssumptions =
    changementSystemeChauffage === undefined
      ? {}
      : toChangementSystemeAssumptions({
          hasUnspecifiedShare: [
            changementSystemeChauffage.fractionCibleElectricite,
            changementSystemeChauffage.fractionCibleGazNaturel,
            changementSystemeChauffage.fractionCibleFioul,
            changementSystemeChauffage.fractionCibleBois,
            changementSystemeChauffage.fractionCibleReseauChaleur,
          ].some((share) => share === undefined),
        })
  const projectionAssumptions = toProjectionAssumptions({ projection: parameters.projection, defaultGasShare })
  const sobrieteAssumptions =
    sobriete === undefined ? {} : toConsumptionReductionAssumption(sobriete.fractionReductionConsommation)
  if (renovation === undefined) return { ...changementAssumptions, ...sobrieteAssumptions, ...projectionAssumptions }
  const renovationAssumptions = Object.fromEntries(
    Object.entries(toRenovationAssumptions()).map(([name, assumption]) => [
      name === 'nationalHeatingShares' && changementSystemeChauffage !== undefined
        ? RENOVATION_NATIONAL_HEATING_SHARES
        : name,
      assumption,
    ]),
  )
  return { ...renovationAssumptions, ...changementAssumptions, ...sobrieteAssumptions, ...projectionAssumptions }
}

// Source : choix de conception, non validé : sans projection, le facteur du gaz n'évolue pas
const NO_GAS_REDUCTION: BigNumber = toBig('0')

function readDefaultGas({
  dataSource,
  projection,
}: {
  dataSource: DataSource
  projection: ScenarioResidentielRequest['parameters']['projection']
}): Result<BigNumber, DataSourceError> {
  return projection === undefined
    ? ok(NO_GAS_REDUCTION)
    : readDefaultGasDecarbonation({ dataSource, year: projection.anneeHorizon })
}

function combineScenarioResidentiel({
  request,
  context,
}: {
  request: ScenarioResidentielRequest
  context: EstimationContext
}): Result<ScenarioOutcome, EstimationError> {
  const { territory, parameters } = request
  const { dataSource, getCommunesOf, getDepartementByCommune } = context
  return Result.combine(
    SCENARIO_RESIDENTIEL_LEVERS.map((lever) => computedStatusOf({ lever, level: territory.level })),
  ).andThen((statuses) =>
    getCommunesOf(territory)
      .andThen((communes) =>
        getResidentialInputs({ dataSource, territory, communes }).andThen((inputs) =>
          parameters.renovation === undefined
            ? ok<{ inputs: typeof inputs; housingSurfaces: undefined }, DataSourceError>({ inputs, housingSurfaces: undefined })
            : readHousingSurfaces({ dataSource, territory, communes, getDepartementByCommune }).map(
                (housingSurfaces) => ({ inputs, housingSurfaces }),
              ),
        ),
      )
      .andThen(({ inputs, housingSurfaces }) =>
        readDefaultGas({ dataSource, projection: parameters.projection }).andThen((defaultGasShare) =>
          combineResidentialLevers({
            state: createResidentialState(inputs),
            parameters,
            housingSurfaces,
            defaultGasFactorReduction: defaultGasShare,
          }).map((combination) => ({ combination, defaultGasShare })),
        ),
      )
      .map(({ combination, defaultGasShare }) => ({
        combination,
        statuses,
        appliedAssumptions: toResidentielAssumptions({ parameters, defaultGasShare }),
        scopeLimit: combination.projection === undefined ? WITHOUT_PROJECTION_LIMIT : POPULATION_PROJECTION_LIMIT,
        liftedLimits: [],
        sharedLimits: [],
      })),
  )
}

export { combineScenarioResidentiel }
