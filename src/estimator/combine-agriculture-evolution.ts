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
import type { AgricultureEvolution, ProjectionEvolution, ProjectionStep } from './combination.ts'
import { readDefaultGasDecarbonation, toDefaultGasAssumption } from './default-gas-decarbonation.ts'
import type { ScenarioAgricultureRequest } from './scenario-agriculture-request.ts'

type AgricultureProjection = NonNullable<ScenarioAgricultureRequest['parameters']['projection']>

type Parameters_ = ScenarioAgricultureRequest['parameters']

// Source : élément neutre de l'addition : aucune réduction cumulée avant la première évolution
const NO_REDUCTION: BigNumber = toBig('0')

type EvolutionStep = {
  readonly evolution: ProjectionEvolution
  readonly reduction: BigNumber
}

type Evolution = {
  readonly fields: Partial<AgricultureEvolution>
  readonly reductions: readonly BigNumber[]
  readonly steps: readonly EvolutionStep[]
  readonly appliedAssumptions: AppliedAssumptions
}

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
    readDefaultGasDecarbonation({ dataSource, year }),
  ]).map(([geneticSelection, gasShare]) => ({ geneticSelection: geneticSelection.negated(), gasShare }))
}

// Source : choix de conception, non validé : hypothèse annoncée de la sélection génétique saisie, avec sa source et sa limite
const GENETIC_SELECTION_ASSUMPTION = {
  value: 'baisse du facteur d’émission du méthane de fermentation entérique, appliquée aux émissions restantes après les leviers',
  source:
    'Feuille SG Agriculture du tableur PlanET (ligne 68) et hypothèses de la SNBC : pourcentage de 0 à 5 %, valable à l’horizon de 50 ans ; applicable aux émissions de fermentation entérique des effectifs du territoire après réduction des effectifs et des émissions entériques de elevage_durable',
  limit:
    'Le pourcentage est saisi par la collectivité, la SNBC ne le donnant pas par territoire ; les effluents (méthane et protoxyde d’azote) ne sont pas touchés',
} as const

// Source : choix de conception, non validé : limite annoncée de la décarbonation de l'électricité saisie
const ELECTRICITY_LIMIT =
  'Valeur saisie par la collectivité, sans valeur par défaut : la série du mix électrique, calculée par le CITEPA sur le mix de la SNBC, n’est pas publiée'

// Source : choix de conception, non validé : limite annoncée du mix gazier saisi, qui remplace la valeur par défaut
const ENTERED_GAS_LIMIT =
  'Valeur saisie par la collectivité, qui remplace la valeur par défaut de la SNBC3 (part de biométhane du réseau de gaz)'

// Source : choix de conception, non validé : limite annoncée de la baisse du facteur des réseaux de chaleur saisie
const HEAT_LIMIT =
  'Valeur saisie par la collectivité, sans valeur par défaut : le tableur la rattache au levier de décarbonation des réseaux de chaleur, qui dépend du territoire'

// Source : feuille SG Agriculture du tableur PlanET, ligne 68, et fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Agriculture, ligne 63 : « sélection génétique », 0 en 2030 et −5 % en 2050, interpolée linéairement à l'horizon ; choix de conception, non validé : hypothèse annoncée de la sélection génétique par défaut
const DEFAULT_GENETIC_SELECTION_SOURCE =
  'Hypothèses de la SNBC3 (run 3), feuille Agriculture, ligne 63 : baisse des émissions de la fermentation entérique par la sélection génétique, 0 en 2030 et 5 % en 2050, interpolée linéairement à l’année d’horizon ; feuille SG Agriculture du tableur PlanET, ligne 68 : « entre 0 et 5 % »'

// Source : choix de conception, non validé : limite annoncée de la sélection génétique par défaut
const DEFAULT_GENETIC_SELECTION_LIMIT =
  'Valeur nationale appliquée à tous les territoires ; le fichier de la SNBC3 n’indique pas sa licence ; non calculée à l’EPCI, faute d’effectifs ; remplacée par la valeur saisie dans selectionGenetique'

function decarbonationAssumption({ share, source, limit }: { share: BigNumber; source: string; limit: string }) {
  return { value: share.toFixed(), source, limit }
}

// Source : choix de conception, non validé : source annoncée de l'hypothèse electricity
const ELECTRICITY_SOURCE =
  'Feuille SG Agriculture du tableur PlanET, bloc « Evolution du mix électrique » : facteur d’émission après évolution du mix, appliqué à la consommation électrique après les leviers ; documentation fonctionnelle PlanET (juin 2026), 8.1.4 : intensité carbone de l’électricité embarquée selon le mix électrique ; baisse du facteur d’émission de l’électricité à l’année d’horizon par rapport à 2023'

// Source : choix de conception, non validé : source annoncée de l'hypothèse gas
const GAS_SOURCE =
  'Feuille SG Agriculture du tableur PlanET, bloc « Evolution du mix gazier » : facteur d’émission du gaz selon la part de biogaz injectée ; documentation fonctionnelle PlanET (juin 2026), 8.1.4 : intensité carbone du gaz embarquée selon l’incorporation de biogaz ; baisse du facteur d’émission du gaz à l’année d’horizon par rapport à 2023, appliquée directement sans passer par la part de biogaz'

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
  if (selection === undefined) return ok({ fields: {}, reductions: [], steps: [], appliedAssumptions: {} })
  return readRemainingEntericEmissions({ territory, animals: parameters.elevageDurable?.animaux, context }).map(
    (remaining) => {
      const reduction = remaining.times(selection.value)
      return {
        fields: { remainingEntericEmissions: toOutput(remaining), geneticSelectionReduction: toOutput(reduction) },
        reductions: [reduction],
        steps: [{ evolution: 'genetic_selection', reduction }],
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
  const { decarbonationElectricite, decarbonationGaz, reductionFacteurChaleur } = projection
  const electricityShare = decarbonationElectricite
  const gasShare = decarbonationGaz ?? defaultGasShare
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
    steps: [
      { evolution: 'electricity_gas_mix', reduction: electricity === undefined ? gas : electricity.plus(gas) },
      ...(heat === undefined ? [] : [{ evolution: 'heat_networks' as const, reduction: heat }]),
    ],
    appliedAssumptions: {
      ...(electricityShare === undefined
        ? {}
        : {
            electricityDecarbonation: decarbonationAssumption({ share: electricityShare, source: ELECTRICITY_SOURCE, limit: ELECTRICITY_LIMIT }),
          }),
      gasDecarbonation:
        decarbonationGaz === undefined
          ? toDefaultGasAssumption({ share: gasShare, sheet: 'SG Agriculture' })
          : decarbonationAssumption({ share: gasShare, source: GAS_SOURCE, limit: ENTERED_GAS_LIMIT }),
      ...(reductionFacteurChaleur === undefined
        ? {}
        : {
            heatDecarbonation: decarbonationAssumption({ share: reductionFacteurChaleur, source: HEAT_SOURCE, limit: HEAT_LIMIT }),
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

function toProjectionSteps(steps: readonly EvolutionStep[]): readonly ProjectionStep[] {
  type Cumul = { readonly cumulative: BigNumber; readonly steps: readonly ProjectionStep[] }
  return steps.reduce<Cumul>(
    ({ cumulative, steps: done }, { evolution, reduction }) => {
      const next = cumulative.plus(reduction)
      return {
        cumulative: next,
        steps: [...done, { evolution, reduction: toOutput(reduction), cumulativeReduction: toOutput(next) }],
      }
    },
    { cumulative: NO_REDUCTION, steps: [] },
  ).steps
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
    const [geneticSelection, energyMixes] = evolutions
    const orderedSteps = [...energyMixes.steps, ...geneticSelection.steps]
    return {
      evolution: {
        ...fields,
        steps: toProjectionSteps(orderedSteps),
        horizonYear: projection.anneeHorizon.toFixed(),
        totalReduction: toOutput(toBig(reduction.toFixed()).plus(evolutionReduction)),
      },
      appliedAssumptions,
    }
  })
}

export { combineAgricultureEvolution }
