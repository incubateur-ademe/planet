import type BigNumber from 'bignumber.js'
import { Result, ok } from 'neverthrow'
import { readPassengerNationalDefaults, type PassengerNationalDefaults } from '../application/data/snbc3-hypotheses-nationales/read-passenger-defaults.ts'
import { toBig } from '../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../domain/data-source.ts'
import { getPassengerTransportInputs } from '../application/data/transport-personnes/get-passenger-transport-inputs.ts'
import { readBusGasShare } from '../application/data/transport-personnes/read-bus-gas-share.ts'
import { readThermalFleet } from '../application/data/transport-personnes/read-thermal-fleet.ts'
import { toPassengerTransportAssumptions } from '../application/data/transport-personnes/to-passenger-transport-assumptions.ts'
import { computedStatusOf, ensureLevelComputed } from '../application/estimate/ensure-level-computed.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { LEVER_LIMITS, type LeverLimit } from '../domain/lever-limits.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import { calculatePassengerEmissions, createPassengerState, type PassengerThermalFleet } from '../domain/passenger-transport.ts'
import { toEcodrivingPotentialAssumption } from '../levers/transport-personnes-efficacite/index.ts'
import { toElectrificationAssumptions } from '../levers/transport-personnes-electrification/index.ts'
import { combinePassengerLevers } from './combine-passenger-levers.ts'
import { deduceOutOfScopeEmissions, toInventoryAssumptions, type ResolvedInventory } from './inventory-at-date.ts'
import { toTransportInventoryScope } from './inventory-scope-limits.ts'
import { resolveTransportInventoryAtDate } from './resolve-inventory-at-date.ts'
import { resolvePassengerOutOfScope } from './resolve-passenger-out-of-scope.ts'
import { toOutput } from './chain-stages.ts'
import type { ScenarioOutcome } from './combination.ts'
import type { ScenarioPersonnesRequest } from './scenario-personnes-request.ts'
import { WITHOUT_PROJECTION_LIMIT } from './without-projection-limit.ts'

type PersonnesProjection = NonNullable<ScenarioPersonnesRequest['parameters']['projection']>

// Source : choix de conception, non validé : les leviers du scénario Personnes, dont le niveau du territoire doit être calculé pour que le scénario le soit
const SCENARIO_PERSONNES_LEVERS: readonly LeverId[] = [
  'transport_personnes_sobriete_deplacements',
  'transport_personnes_report_modal',
  'transport_personnes_efficacite',
  'transport_personnes_electrification',
]

// Source : choix de conception, non validé : les limites communes aux quatre leviers sont celles du levier d'efficacité, que les trois autres renvoient à « celles du levier d'efficacité » ; le scénario les annonce toujours, avec leur définition complète
const SHARED_LIMIT_LABELS: readonly string[] = [
  'Hexagone et moins de 100 km',
  'Part du ferré par défaut',
  'Deux-roues motorisés',
  'Facteur des voitures',
]

// Source : choix de conception, non validé : les limites communes sont reprises du levier d'efficacité par leur libellé
const SHARED_LIMITS = LEVER_LIMITS.transport_personnes_efficacite.filter(({ limit }) =>
  SHARED_LIMIT_LABELS.includes(limit),
)

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : les kilomètres.passagers suivent l'évolution de la population, de l'emploi et des consommations, des intensités carbone (mix électrique, biocarburants) ; le hors périmètre suit la population, l'efficacité des véhicules particuliers et l'intensité carbone des vecteurs
const POPULATION_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Projection limitée à la population et aux évolutions saisies',
  effect:
    'Le résultat projeté suit l’évolution de la population, appliquée aux passagers.km de la voiture et du transport collectif, et celles saisies : emploi réparti entre résidents sur place, résidents hors du territoire et frontaliers, et mix électrique ; la baisse de consommation et les biocarburants suivent la SNBC3, paramètres d’évolution nationale fixés par la méthode, les bus au gaz suivant la consommation des poids lourds au gaz sans biocarburants ; le hors périmètre n’est projeté que s’il est saisi (emissionsHorsPerimetre ou emissionsHorsPerimetreParVehicule)',
}

// Source : feuille Scénario global transport du tableur PlanET : chaque motorisation suit sa propre consommation, et les biocarburants ne s'appliquent pas au gaz ; le paquet sépare le gaz des bus (jeu transport-personnes, bus_thermal_gas_emission_share), pas celui des voitures, faute de série de consommation SNBC3
const THERMAL_GAS_LIMIT =
  'appliquée à la part thermique liquide du parc : les bus au gaz en sont exclus et suivent la consommation des poids lourds au gaz de la SNBC3, comme le tableur ; les voitures au gaz restent comptées avec l’essence et le diesel, faute de série de consommation dans le paquet'

// Source : choix de conception, non validé : limite annoncée du mix électrique saisi de la projection des personnes
const ELECTRICITY_MIX_LIMIT =
  'Valeur saisie par la collectivité, sans valeur par défaut : la série du mix électrique, calculée par le CITEPA sur le mix de la SNBC, n’est pas publiée sous cette forme'

// Source : choix de conception, non validé : source annoncée d'une évolution nationale saisie de la projection des personnes
function nationalEvolutionSource(parameter: string): string {
  return `Valeur saisie : feuille Scénario global transport, évolution structurelle « ${parameter} » ; documentation fonctionnelle PlanET (juin 2026), 8.1.4 et 8.2.3`
}

// Source : feuille Scénario global transport du tableur PlanET, matrice « Identification et variation du hors périmètre » (C19:Q27) : chaque type de véhicule suit sa propre chaîne d'évolutions, mix électrique compris (colonne O) ; le tableau des lignes 244 à 253, sans mix ni consommation des bus, n'est pas suivi
const OUT_OF_SCOPE_CHAIN =
  'feuille Scénario global transport, « Identification et variation du hors périmètre » (C19:Q27) : les voitures suivent l’électrification saisie dans les leviers, la population, la baisse de consommation et les biocarburants ; les deux-roues, la population et les biocarburants de l’essence ; les bus et cars, l’électrification des leviers, la population, la baisse de consommation des transports collectifs et les biocarburants ; le mix électrique s’applique aux voitures et aux bus et cars'

// Source : documentation fonctionnelle PlanET (juin 2026), 8.3 : « Par défaut, PlanET propose la répartition au niveau national » ; émissions du transport de la SNBC3 en 2023, Hexagone (jeu snbc3-emissions-transport)
const OUT_OF_SCOPE_KEY_SOURCE =
  'réparti avec la clé nationale des émissions hors domicile-travail de la SNBC3 en 2023 (voitures 89,32 %, bus et cars 7,30 %, deux-roues 3,38 %)'

// Source : choix de conception, non validé : limite annoncée du hors périmètre saisi des personnes
const OUT_OF_SCOPE_LIMIT =
  'Les bus et cars hors périmètre comprennent la part du domicile-travail que les leviers comptent déjà, si la collectivité la reprend de son inventaire : elle est comptée deux fois. L’emploi n’est pas appliqué, seule la population l’est'

// Source : choix de conception, non validé : limite annoncée de la répartition d'un total par la clé nationale
const OUT_OF_SCOPE_KEY_LIMIT =
  'La répartition nationale peut s’écarter de celle du territoire, que la collectivité peut saisir dans emissionsHorsPerimetreParVehicule'

// Source : choix de conception, non validé : source annoncée du hors périmètre déduit de l'inventaire à date
const DEDUCED_OUT_OF_SCOPE_SOURCE = 'Déduit de l’inventaire à date saisi (inventaireADate), moins la part calculée par les leviers'

function toDeducedOutOfScopeAssumptions({
  projection,
  deducedOutOfScope,
}: {
  projection: ScenarioPersonnesRequest['parameters']['projection']
  deducedOutOfScope: BigNumber | undefined
}): AppliedAssumptions {
  if (projection === undefined || deducedOutOfScope === undefined) return {}
  return {
    outOfScopeEmissions: {
      value: toOutput(deducedOutOfScope),
      source: `${DEDUCED_OUT_OF_SCOPE_SOURCE}, ${OUT_OF_SCOPE_KEY_SOURCE} ; ${OUT_OF_SCOPE_CHAIN}`,
      limit: OUT_OF_SCOPE_KEY_LIMIT,
    },
  }
}

function toPassengerOutOfScopeAssumptions(projection: PersonnesProjection): AppliedAssumptions {
  const { emissionsHorsPerimetre, emissionsHorsPerimetreParVehicule } = projection
  if (emissionsHorsPerimetreParVehicule !== undefined) {
    const { voitures, deuxRoues, busCars } = emissionsHorsPerimetreParVehicule
    return {
      outOfScopeEmissions: {
        value: `voitures ${voitures.toFixed()}, deux-roues ${deuxRoues.toFixed()}, bus et cars ${busCars.toFixed()}`,
        source: `Valeurs saisies par type de véhicule, tirées de l’inventaire du territoire hors du domicile-travail ; ${OUT_OF_SCOPE_CHAIN}`,
        limit: OUT_OF_SCOPE_LIMIT,
      },
    }
  }
  if (emissionsHorsPerimetre === undefined) return {}
  return {
    outOfScopeEmissions: {
      value: emissionsHorsPerimetre.toFixed(),
      source: `Valeur saisie, tirée de l’inventaire du territoire hors du domicile-travail, ${OUT_OF_SCOPE_KEY_SOURCE} ; ${OUT_OF_SCOPE_CHAIN}`,
      limit: `${OUT_OF_SCOPE_LIMIT}. ${OUT_OF_SCOPE_KEY_LIMIT}`,
    },
  }
}

// Source : choix de conception, non validé : source annoncée d'une valeur nationale de la projection des personnes lue dans la SNBC3
function defaultSource(parameter: string, detail: string): string {
  return `Hypothèses de la SNBC3 (run 3), ${detail} ; feuille Scénario global transport, évolution structurelle « ${parameter} » : FE × consommation future ÷ actuelle, par motorisation`
}

// Source : choix de conception, non validé : les valeurs nationales par défaut sont annoncées à six décimales
const DEFAULT_DECIMAL_PLACES = 6

// Source : feuille Scénario global structure du tableur PlanET, A54 : « Les paramètres d'évolution nationale sont des paramètres fixés par la méthode » ; limite annoncée d'une valeur nationale de la projection des personnes
const DEFAULT_LIMIT =
  'Valeur nationale appliquée à tous les territoires, fixée par la méthode : elle ne se saisit pas ; le fichier de la SNBC3 n’indique pas sa licence'

function toNationalEvolutionAssumptions({
  projection,
  nationalDefaults,
}: {
  projection: PersonnesProjection
  nationalDefaults: PassengerNationalDefaults
}): AppliedAssumptions {
  const {
    decarbonationElectricite,
    evolutionEmplois,
    repartitionFluxDomicileTravail,
  } = projection
  return {
    ...toPassengerOutOfScopeAssumptions(projection),
    ...(repartitionFluxDomicileTravail === undefined
      ? {}
      : {
          employmentEvolution: {
            value: (evolutionEmplois ?? projection.evolutionPopulation).toFixed(),
            source:
              evolutionEmplois === undefined
                ? 'Par défaut, l’évolution de la population : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : l’évolution de la population « permet par règle de trois de projeter une évolution du nombre d’emplois et d’actifs » ; feuille Scénario global transport, « Nouveaux emplois = emplois × (population future ÷ actuelle − 1) »'
                : 'Valeur saisie : documentation fonctionnelle PlanET (juin 2026), 8.2.3 : « évolution ajustée du nombre d’emplois et d’actifs » ; la population porte sur les résidents, l’emploi sur ceux qui travaillent sur le territoire',
            limit:
              'Les résidents travaillant sur place suivent 1 + population + emploi, comme la forme du tableur (D1 × [I1 × (1 + p) + I1 ÷ (I1 + I3) × ΔE]) : à emploi égal à la population, leur croissance est comptée deux fois, ce que la documentation ne tranche pas. La répartition saisie vaut pour la voiture et le transport collectif ; le tableur la donne par mode',
          },
        }),
    carConsumptionReduction: {
      value: `thermique ${nationalDefaults.carThermalConsumptionReduction.decimalPlaces(DEFAULT_DECIMAL_PLACES).toFixed()}, électrique ${nationalDefaults.carElectricConsumptionReduction.decimalPlaces(DEFAULT_DECIMAL_PLACES).toFixed()}`,
      source: defaultSource(
        'Baisse de la consommation par kilomètre des véhicules',
        'feuille Transports, lignes 131 et 132 : consommation des voitures thermiques et électriques à l’année d’horizon rapportée à 2023',
      ),
      limit: DEFAULT_LIMIT,
    },
    publicTransportConsumptionReduction: {
      value: `thermique ${nationalDefaults.busThermalConsumptionReduction.decimalPlaces(DEFAULT_DECIMAL_PLACES).toFixed()}, gaz ${nationalDefaults.busGasConsumptionReduction.decimalPlaces(DEFAULT_DECIMAL_PLACES).toFixed()}, électrique ${nationalDefaults.busElectricConsumptionReduction.decimalPlaces(DEFAULT_DECIMAL_PLACES).toFixed()}`,
      source: defaultSource(
        'Baisse de la consommation par kilomètre des PL (TC compris)',
        'feuille Transports, lignes 163, 164 et 165 : consommation des poids lourds, diesel, gaz et électrique, à l’année d’horizon rapportée à 2023, appliquée aux bus et aux cars selon leur part de gaz',
      ),
      limit: DEFAULT_LIMIT,
    },
    ...(decarbonationElectricite === undefined
      ? {}
      : {
          electricityDecarbonation: {
            value: decarbonationElectricite.toFixed(),
            source: `${nationalEvolutionSource('Evolution du mix électrique')} ; baisse du facteur d’émission de l’électricité à l’année d’horizon par rapport à 2023, appliquée au facteur de la part électrique du parc`,
            limit: ELECTRICITY_MIX_LIMIT,
          },
        }),
    biofuelFactorReduction: {
      value: `voiture ${nationalDefaults.carBiofuelReduction.decimalPlaces(DEFAULT_DECIMAL_PLACES).toFixed()}, bus ${nationalDefaults.busBiofuelReduction.decimalPlaces(DEFAULT_DECIMAL_PLACES).toFixed()}`,
      source: defaultSource(
        'Augmentation de la part de biocarburant',
        'feuille Transports, lignes 233 et 234 : hausse du taux d’incorporation de biocarburants depuis 2023, moyenne de l’essence et du diesel pour la voiture, diesel pour le bus',
      ),
      limit: `${DEFAULT_LIMIT} ; ${THERMAL_GAS_LIMIT}`,
    },
  }
}

function toPopulationAssumption({
  projection,
  nationalDefaults,
}: {
  projection: ScenarioPersonnesRequest['parameters']['projection']
  nationalDefaults: PassengerNationalDefaults
}): AppliedAssumptions {
  if (projection === undefined) return {}
  return {
    ...toNationalEvolutionAssumptions({ projection, nationalDefaults }),
    populationEvolution: {
      value: projection.evolutionPopulation.toFixed(),
      source:
        'Valeur saisie : documentation fonctionnelle PlanET (juin 2026), 8.1.3 et 8.2.3, propose par défaut l’évolution de la population selon l’Insee, absente du paquet',
      limit:
        'Sans repartitionFluxDomicileTravail, tous les passagers.km domicile-travail suivent la seule population, alors qu’ils dépendent aussi de l’emploi et de la répartition entre résidents, extérieurs et frontaliers',
    },
  }
}

function toPersonnesAssumptions({
  parameters,
  thermalFleet,
  sharedAssumptions,
  nationalDefaults,
  deducedOutOfScope,
  inventory,
}: {
  parameters: ScenarioPersonnesRequest['parameters']
  thermalFleet: PassengerThermalFleet
  sharedAssumptions: AppliedAssumptions
  nationalDefaults: PassengerNationalDefaults
  deducedOutOfScope: BigNumber | undefined
  inventory: ResolvedInventory | undefined
}): AppliedAssumptions {
  const { efficacite, electrification } = parameters
  const efficaciteAssumptions = efficacite === undefined ? {} : toEcodrivingPotentialAssumption()
  const electrificationAssumptions =
    electrification === undefined
      ? {}
      : toElectrificationAssumptions({
          fractions: {
            carElectrification: electrification.fractionElectrificationVoiture,
            busElectrification: electrification.fractionElectrificationBus,
          },
          thermalFleet,
        })
  return {
    ...sharedAssumptions,
    ...efficaciteAssumptions,
    ...electrificationAssumptions,
    ...toPopulationAssumption({ projection: parameters.projection, nationalDefaults }),
    ...toInventoryAssumptions(inventory, toTransportInventoryScope(inventory)),
    ...toDeducedOutOfScopeAssumptions({ projection: parameters.projection, deducedOutOfScope }),
  }
}

// Source : choix de conception, non validé : sans projection, aucune évolution nationale n'est appliquée, ce que des baisses nulles expriment
const NO_NATIONAL_DEFAULTS: PassengerNationalDefaults = {
  carThermalConsumptionReduction: toBig('0'),
  carElectricConsumptionReduction: toBig('0'),
  busThermalConsumptionReduction: toBig('0'),
  busElectricConsumptionReduction: toBig('0'),
  busGasConsumptionReduction: toBig('0'),
  carBiofuelReduction: toBig('0'),
  busBiofuelReduction: toBig('0'),
  twoWheelerBiofuelReduction: toBig('0'),
}

function readNationalDefaults({
  dataSource,
  projection,
}: {
  dataSource: DataSource
  projection: ScenarioPersonnesRequest['parameters']['projection']
}): Result<PassengerNationalDefaults, DataSourceError> {
  return projection === undefined
    ? ok(NO_NATIONAL_DEFAULTS)
    : readPassengerNationalDefaults({ dataSource, year: projection.anneeHorizon })
}

function combineScenarioPersonnes({
  request,
  context,
}: {
  request: ScenarioPersonnesRequest
  context: EstimationContext
}): Result<ScenarioOutcome, EstimationError> {
  const { territory, parameters } = request
  const { dataSource, getCommunesOf, getRegionByCommune } = context
  return Result.combine(
    SCENARIO_PERSONNES_LEVERS.map((lever) => computedStatusOf({ lever, level: territory.level })),
  ).andThen((statuses) =>
    ensureLevelComputed({ lever: 'transport_personnes_sobriete_deplacements', level: territory.level })
      .map((level) => ({ ...territory, level }))
      .andThen((typedTerritory) =>
        getCommunesOf(typedTerritory).andThen((communes) =>
          Result.combine([
            getPassengerTransportInputs({
              dataSource,
              territory: typedTerritory,
              communes,
              requestedRailShare: parameters.fractionFerroviaireTransportsCollectifs,
              getRegionByCommune,
            }),
            readThermalFleet({ dataSource, territory: typedTerritory }),
            readBusGasShare({ dataSource, territory: typedTerritory }),
            readNationalDefaults({ dataSource, projection: parameters.projection }),
            resolveTransportInventoryAtDate({
              dataSource,
              territory: typedTerritory,
              inventaireADate: parameters.inventaireADate,
              mode: 'passenger',
            }),
          ]),
        ),
      )
      .andThen(([inputs, thermalFleet, busThermalGasShare, nationalDefaults, inventory]) => {
        const { transportInputs, railShare, railEmissionFactor } = inputs
        const state = createPassengerState({
          flows: transportInputs,
          railShare: railShare.fraction,
          railEmissionFactor: railEmissionFactor.emissionFactor,
          thermalFleet,
          busThermalGasShare,
        })
        const deducedOutOfScope = deduceOutOfScopeEmissions({
          inventory,
          leverScopeEmissions: calculatePassengerEmissions(state),
        })
        return resolvePassengerOutOfScope({ dataSource, projection: parameters.projection, deducedOutOfScope }).map(
          (outOfScope) => {
            const combination = combinePassengerLevers({ state, parameters, nationalDefaults, outOfScope, inventory })
            return {
              combination,
              statuses,
              appliedAssumptions: toPersonnesAssumptions({
                parameters,
                thermalFleet,
                sharedAssumptions: toPassengerTransportAssumptions(inputs),
                nationalDefaults,
                deducedOutOfScope,
                inventory,
              }),
              scopeLimit: combination.projection === undefined ? WITHOUT_PROJECTION_LIMIT : POPULATION_PROJECTION_LIMIT,
              liftedLimits: [],
              sharedLimits: SHARED_LIMITS,
            }
          },
        )
      }),
  )
}

export { combineScenarioPersonnes }
