import type BigNumber from 'bignumber.js'
import { Result, ok } from 'neverthrow'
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

// Source : choix de conception, non validé : hypothèse annoncée de la sélection génétique, avec sa source et sa limite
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

function decarbonationAssumption({ share, source }: { share: BigNumber; source: string }) {
  return { value: share.toFixed(), source, limit: SHARED_ENERGY_LIMIT }
}

// Source : choix de conception, non validé : source annoncée de l'hypothèse electricity
const ELECTRICITY_SOURCE =
  'Feuille SG Agriculture du tableur PlanET, bloc « Evolution du mix électrique » : facteur d’émission après évolution du mix, appliqué à la consommation électrique après les leviers ; documentation fonctionnelle PlanET (juin 2026), 8.1.4 : intensité carbone de l’électricité embarquée selon le mix électrique ; saisie interpolée linéairement entre les années données, à partir de 0 en 2023'

// Source : choix de conception, non validé : source annoncée de l'hypothèse gas
const GAS_SOURCE =
  'Feuille SG Agriculture du tableur PlanET, bloc « Evolution du mix gazier » : facteur d’émission du gaz selon la part de biogaz injectée ; documentation fonctionnelle PlanET (juin 2026), 8.1.4 : intensité carbone du gaz embarquée selon l’incorporation de biogaz ; le paquet applique directement la baisse du facteur saisie, sans passer par la part de biogaz'

// Source : choix de conception, non validé : source annoncée de l'hypothèse heat
const HEAT_SOURCE =
  'Feuille SG Agriculture du tableur PlanET, bloc « Levier décarbonation des réseaux de chaleur » : pourcentage de réduction du facteur d’émission moyen des réseaux de chaleur du territoire, appliqué à la consommation de chaleur après les leviers'

function combineGeneticSelection({
  territory,
  parameters,
  selection,
  context,
}: {
  territory: Territory<Level>
  parameters: Parameters_
  selection: BigNumber | undefined
  context: EstimationContext
}): Result<Evolution, EstimationError> {
  if (selection === undefined) return ok({ fields: {}, reductions: [], appliedAssumptions: {} })
  return readRemainingEntericEmissions({ territory, animals: parameters.elevageDurable?.animaux, context }).map(
    (remaining) => {
      const reduction = remaining.times(selection)
      return {
        fields: { remainingEntericEmissions: toOutput(remaining), geneticSelectionReduction: toOutput(reduction) },
        reductions: [reduction],
        appliedAssumptions: { geneticSelection: GENETIC_SELECTION_ASSUMPTION },
      }
    },
  )
}

function toEnergyEvolution({
  remaining,
  projection,
}: {
  remaining: RemainingEnergyEmissions
  projection: AgricultureProjection
}): Evolution {
  const { anneeHorizon, decarbonationElectricite, decarbonationGaz, reductionFacteurChaleur } = projection
  const electricityShare =
    decarbonationElectricite === undefined
      ? undefined
      : decarbonationAt({ decarbonation: decarbonationElectricite, year: anneeHorizon })
  const gasShare =
    decarbonationGaz === undefined
      ? undefined
      : decarbonationAt({ decarbonation: decarbonationGaz, year: anneeHorizon })
  const electricity = electricityShare === undefined ? undefined : remaining.electricity.times(electricityShare)
  const gas = gasShare === undefined ? undefined : remaining.naturalGas.times(gasShare)
  const heat = reductionFacteurChaleur === undefined ? undefined : remaining.heat.times(reductionFacteurChaleur)
  return {
    fields: {
      ...(electricity === undefined ? {} : { electricityDecarbonationReduction: toOutput(electricity) }),
      ...(gas === undefined ? {} : { gasDecarbonationReduction: toOutput(gas) }),
      ...(heat === undefined ? {} : { heatDecarbonationReduction: toOutput(heat) }),
    },
    reductions: [electricity, gas, heat].filter((reduction): reduction is BigNumber => reduction !== undefined),
    appliedAssumptions: {
      ...(electricityShare === undefined
        ? {}
        : {
            electricityDecarbonation: decarbonationAssumption({ share: electricityShare, source: ELECTRICITY_SOURCE }),
          }),
      ...(gasShare === undefined
        ? {}
        : {
            gasDecarbonation: decarbonationAssumption({ share: gasShare, source: GAS_SOURCE }),
          }),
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
  context,
}: {
  territory: Territory<Level>
  parameters: Parameters_
  projection: AgricultureProjection
  context: EstimationContext
}): Result<Evolution, EstimationError> {
  const { decarbonationElectricite, decarbonationGaz, reductionFacteurChaleur } = projection
  const isRequested = [decarbonationElectricite, decarbonationGaz, reductionFacteurChaleur].some(
    (evolution) => evolution !== undefined,
  )
  if (!isRequested) return ok({ fields: {}, reductions: [], appliedAssumptions: {} })
  return readRemainingEnergyEmissions({ territory, parameters: parameters.batimentsMachinesAgricoles, context }).map(
    (remaining) => toEnergyEvolution({ remaining, projection }),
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
  return Result.combine([
    combineGeneticSelection({ territory, parameters, selection: projection.selectionGenetique, context }),
    combineEnergyMixes({ territory, parameters, projection, context }),
  ]).map((evolutions) => {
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
