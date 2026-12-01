import type BigNumber from 'bignumber.js'
import { Result, ok } from 'neverthrow'
import { readNationalAssumption } from '../application/data/snbc3-hypotheses-nationales/read-national-assumption.ts'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { sum, toBig } from '../domain/big-number.ts'
import type { Level, Territory } from '../domain/territory.ts'
import { readRemainingEnergyEmissions } from '../levers/batiments-machines-agricoles/index.ts'
import type { RemainingEnergyEmissions } from '../levers/batiments-machines-agricoles/index.ts'
import { readRemainingEntericEmissions } from '../levers/elevage-durable/index.ts'
import { toOutput } from './chain-stages.ts'
import type { AgricultureEvolution } from './combination.ts'
import { decarbonationAt } from './decarbonation-at-year.ts'
import type { ScenarioAgricultureRequest } from './scenario-agriculture-request.ts'

type AgricultureProjection = NonNullable<ScenarioAgricultureRequest['parameters']['projection']>

type Parameters_ = ScenarioAgricultureRequest['parameters']

type Evolution = {
  readonly fields: Partial<AgricultureEvolution>
  readonly reductions: readonly BigNumber[]
  readonly appliedAssumptions: AppliedAssumptions
}

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Energie, ligne 100 : le taux d'incorporation de biométhane est donné à partir de 2023, année de référence du facteur d'émission du gaz de la Base Empreinte (choix de conception, non validé)
const BIOMETHANE_REFERENCE_YEAR = toBig('2023')

type NationalDefaults = {
  readonly geneticSelection: BigNumber
  readonly gasShare: BigNumber
}

function readNationalDefaults({
  context,
  year,
}: {
  context: EstimationContext
  year: BigNumber
}): Result<NationalDefaults, EstimationError> {
  const { dataSource } = context
  return Result.combine([
    readNationalAssumption({ dataSource, series: 'genetic_selection_reduction', year }),
    readNationalAssumption({ dataSource, series: 'biomethane_share', year }),
    readNationalAssumption({ dataSource, series: 'biomethane_share', year: BIOMETHANE_REFERENCE_YEAR }),
  ]).map(([geneticSelection, biomethane, referenceBiomethane]) => ({
    geneticSelection: geneticSelection.negated(),
    gasShare: biomethane.minus(referenceBiomethane),
  }))
}

// Source : choix de conception, non validé : hypothèse annoncée de la sélection génétique saisie, avec sa source et sa limite
const GENETIC_SELECTION_ASSUMPTION = {
  value: 'baisse du facteur d’émission du méthane de fermentation entérique, appliquée aux émissions restantes après les leviers',
  source:
    'Feuille SG Agriculture du tableur PlanET (ligne 68) et hypothèses de la SNBC : pourcentage de 0 à 5 %, valable à l’horizon de 50 ans ; applicable aux émissions de fermentation entérique des effectifs du territoire après réduction des effectifs et des émissions entériques de elevage_durable',
  limit:
    'Le pourcentage est saisi par la collectivité, la SNBC ne le donnant pas par territoire ; les effluents (méthane et protoxyde d’azote) ne sont pas touchés',
} as const

// Source : choix de conception, non validé : limite annoncée des évolutions des mix énergétiques saisies
const SHARED_ENERGY_LIMIT =
  'Valeur saisie par la collectivité, sans valeur par défaut : les séries nationales de la SNBC (mix électrique du CITEPA, part de biogaz) ne sont pas publiées'

// Source : feuille SG Agriculture du tableur PlanET, ligne 68, et fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Agriculture, ligne 63 : « sélection génétique », 0 en 2030 et −5 % en 2050, interpolée linéairement à l'horizon ; choix de conception, non validé : hypothèse annoncée de la sélection génétique par défaut
const DEFAULT_GENETIC_SELECTION_SOURCE =
  'Hypothèses de la SNBC3 (run 3), feuille Agriculture, ligne 63 : baisse des émissions de la fermentation entérique par la sélection génétique, 0 en 2030 et 5 % en 2050, interpolée linéairement à l’année d’horizon ; feuille SG Agriculture du tableur PlanET, ligne 68 : « entre 0 et 5 % »'

// Source : choix de conception, non validé : limite annoncée de la sélection génétique par défaut
const DEFAULT_GENETIC_SELECTION_LIMIT =
  'Valeur nationale appliquée à tous les territoires ; le fichier de la SNBC3 n’indique pas sa licence ; non calculée à l’EPCI, faute d’effectifs ; remplacée par la valeur saisie dans selectionGenetique'

function decarbonationAssumption({ share, source }: { share: BigNumber; source: string }) {
  return { value: share.toFixed(), source, limit: SHARED_ENERGY_LIMIT }
}

// Source : choix de conception, non validé : source annoncée de l'hypothèse electricity
const ELECTRICITY_SOURCE =
  'Feuille SG Agriculture du tableur PlanET, bloc « Evolution du mix électrique » : facteur d’émission après évolution du mix, appliqué à la consommation électrique après les leviers ; documentation fonctionnelle PlanET (juin 2026), 8.1.4 : intensité carbone de l’électricité embarquée selon le mix électrique ; saisie interpolée linéairement entre les années données, à partir de 0 en 2023'

// Source : choix de conception, non validé : source annoncée de l'hypothèse gas
const GAS_SOURCE =
  'Feuille SG Agriculture du tableur PlanET, bloc « Evolution du mix gazier » : facteur d’émission du gaz selon la part de biogaz injectée ; documentation fonctionnelle PlanET (juin 2026), 8.1.4 : intensité carbone du gaz embarquée selon l’incorporation de biogaz ; le paquet applique directement la baisse du facteur saisie, sans passer par la part de biogaz'

// Source : feuille SG Agriculture du tableur PlanET, bloc « Evolution du mix gazier » : `FE gaz × (1 − (part de biogaz future − part actuelle))` ; fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Energie, ligne 100 : taux d'incorporation de biométhane de 3 % en 2023, 11 % en 2030, 20 % en 2035, 35 % en 2040, 54 % en 2045 et 95 % en 2050 ; choix de conception, non validé : source annoncée du mix gazier par défaut
const DEFAULT_GAS_SOURCE =
  'Hypothèses de la SNBC3 (run 3), feuille Energie, ligne 100 : baisse du facteur du gaz = part de biométhane à l’année d’horizon − part de 2023, interpolée linéairement ; feuille SG Agriculture du tableur PlanET, bloc « Evolution du mix gazier »'

// Source : choix de conception, non validé : limite annoncée du mix gazier par défaut
const DEFAULT_GAS_LIMIT =
  'La part actuelle de biogaz du facteur de la Base Empreinte est prise égale à celle de 2023 de la SNBC3 ; le fichier ne donne pas sa licence ; remplacée par la série saisie dans decarbonationGaz'

// Source : choix de conception, non validé : source annoncée de l'hypothèse heat
const HEAT_SOURCE =
  'Feuille SG Agriculture du tableur PlanET, bloc « Levier décarbonation des réseaux de chaleur » : pourcentage de réduction du facteur d’émission moyen des réseaux de chaleur du territoire, appliqué à la consommation de chaleur après les leviers'

function resolveGeneticSelection({
  territory,
  projection,
  defaults,
}: {
  territory: Territory<Level>
  projection: AgricultureProjection
  defaults: NationalDefaults
}): { value: BigNumber; isEntered: boolean } | undefined {
  if (projection.selectionGenetique !== undefined) return { value: projection.selectionGenetique, isEntered: true }
  return territory.level === 'epci' ? undefined : { value: defaults.geneticSelection, isEntered: false }
}

function combineGeneticSelection({
  territory,
  parameters,
  selection,
  context,
}: {
  territory: Territory<Level>
  parameters: Parameters_
  selection: { value: BigNumber; isEntered: boolean } | undefined
  context: EstimationContext
}): Result<Evolution, EstimationError> {
  if (selection === undefined) return ok({ fields: {}, reductions: [], appliedAssumptions: {} })
  return readRemainingEntericEmissions({ territory, animals: parameters.elevageDurable?.animaux, context }).map(
    (remaining) => {
      const reduction = remaining.times(selection.value)
      return {
        fields: { remainingEntericEmissions: toOutput(remaining), geneticSelectionReduction: toOutput(reduction) },
        reductions: [reduction],
        appliedAssumptions: {
          geneticSelection: selection.isEntered
            ? { ...GENETIC_SELECTION_ASSUMPTION, value: selection.value.toFixed() }
            : {
                value: selection.value.toFixed(),
                source: DEFAULT_GENETIC_SELECTION_SOURCE,
                limit: DEFAULT_GENETIC_SELECTION_LIMIT,
              },
        },
      }
    },
  )
}

function toEnergyEvolution({
  remaining,
  projection,
  defaultGasShare,
}: {
  remaining: RemainingEnergyEmissions
  projection: AgricultureProjection
  defaultGasShare: BigNumber
}): Evolution {
  const { anneeHorizon, decarbonationElectricite, decarbonationGaz, reductionFacteurChaleur } = projection
  const electricityShare =
    decarbonationElectricite === undefined
      ? undefined
      : decarbonationAt({ decarbonation: decarbonationElectricite, year: anneeHorizon })
  const gasShare =
    decarbonationGaz === undefined ? defaultGasShare : decarbonationAt({ decarbonation: decarbonationGaz, year: anneeHorizon })
  const electricity = electricityShare === undefined ? undefined : remaining.electricity.times(electricityShare)
  const gas = remaining.naturalGas.times(gasShare)
  const heat = reductionFacteurChaleur === undefined ? undefined : remaining.heat.times(reductionFacteurChaleur)
  return {
    fields: {
      ...(electricity === undefined ? {} : { electricityDecarbonationReduction: toOutput(electricity) }),
      gasDecarbonationReduction: toOutput(gas),
      ...(heat === undefined ? {} : { heatDecarbonationReduction: toOutput(heat) }),
    },
    reductions: [electricity, gas, heat].filter((reduction): reduction is BigNumber => reduction !== undefined),
    appliedAssumptions: {
      ...(electricityShare === undefined
        ? {}
        : {
            electricityDecarbonation: decarbonationAssumption({ share: electricityShare, source: ELECTRICITY_SOURCE }),
          }),
      gasDecarbonation:
        decarbonationGaz === undefined
          ? { value: gasShare.toFixed(), source: DEFAULT_GAS_SOURCE, limit: DEFAULT_GAS_LIMIT }
          : decarbonationAssumption({ share: gasShare, source: GAS_SOURCE }),
      ...(reductionFacteurChaleur === undefined
        ? {}
        : {
            heatDecarbonation: decarbonationAssumption({ share: reductionFacteurChaleur, source: HEAT_SOURCE }),
          }),
    },
  }
}

function combineEnergyMixes({
  territory,
  parameters,
  projection,
  defaultGasShare,
  context,
}: {
  territory: Territory<Level>
  parameters: Parameters_
  projection: AgricultureProjection
  defaultGasShare: BigNumber
  context: EstimationContext
}): Result<Evolution, EstimationError> {
  return readRemainingEnergyEmissions({ territory, parameters: parameters.batimentsMachinesAgricoles, context }).map(
    (remaining) => toEnergyEvolution({ remaining, projection, defaultGasShare }),
  )
}

function combineAgricultureEvolution({
  territory,
  parameters,
  projection,
  reduction,
  context,
}: {
  territory: Territory<Level>
  parameters: Parameters_
  projection: AgricultureProjection
  reduction: BigNumber
  context: EstimationContext
}): Result<{ evolution: AgricultureEvolution; appliedAssumptions: AppliedAssumptions }, EstimationError> {
  return readNationalDefaults({ context, year: projection.anneeHorizon }).andThen((defaults) =>
    Result.combine([
      combineGeneticSelection({
        territory,
        parameters,
        selection: resolveGeneticSelection({ territory, projection, defaults }),
        context,
      }),
      combineEnergyMixes({ territory, parameters, projection, defaultGasShare: defaults.gasShare, context }),
    ]),
  ).map((evolutions) => {
    const evolutionReduction = sum(evolutions.flatMap(({ reductions }) => reductions))
    const fields = evolutions.reduce<Partial<AgricultureEvolution>>((merged, evolution) => ({ ...merged, ...evolution.fields }), {})
    const appliedAssumptions = evolutions.reduce<AppliedAssumptions>(
      (merged, evolution) => ({ ...merged, ...evolution.appliedAssumptions }),
      {},
    )
    return {
      evolution: {
        ...fields,
        horizonYear: projection.anneeHorizon.toFixed(),
        totalReduction: toOutput(toBig(reduction.toFixed()).plus(evolutionReduction)),
      },
      appliedAssumptions,
    }
  })
}

export { combineAgricultureEvolution }
