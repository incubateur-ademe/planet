import type BigNumber from 'bignumber.js'
import type { Result } from 'neverthrow'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import { sum, toBig } from '../domain/big-number.ts'
import type { Level, Territory } from '../domain/territory.ts'
import { readRemainingEnergyEmissions } from '../levers/batiments-machines-agricoles/index.ts'
import type { RemainingEnergyEmissions } from '../levers/batiments-machines-agricoles/index.ts'
import { toOutput } from './chain-stages.ts'
import type { AgricultureEvolution } from './combination.ts'
import { readDefaultGasDecarbonation, toDefaultGasAssumption } from './default-gas-decarbonation.ts'
import type { ScenarioAgricultureRequest } from './scenario-agriculture-request.ts'

type AgricultureProjection = NonNullable<ScenarioAgricultureRequest['parameters']['projection']>

type Parameters_ = ScenarioAgricultureRequest['parameters']

type Evolution = {
  readonly fields: Partial<AgricultureEvolution>
  readonly reductions: readonly BigNumber[]
  readonly appliedAssumptions: AppliedAssumptions
}

// Source : choix de conception, non validé : limite annoncée de la décarbonation de l'électricité saisie
const ELECTRICITY_LIMIT =
  'Valeur saisie par la collectivité, sans valeur par défaut : la série du mix électrique, calculée par le CITEPA sur le mix de la SNBC, n’est pas publiée'

// Source : choix de conception, non validé : limite annoncée du mix gazier saisi, qui remplace la valeur par défaut
const ENTERED_GAS_LIMIT =
  'Valeur saisie par la collectivité, qui remplace la valeur par défaut de la SNBC3 (part de biométhane du réseau de gaz)'

// Source : choix de conception, non validé : limite annoncée de la baisse du facteur des réseaux de chaleur saisie
const HEAT_LIMIT =
  'Valeur saisie par la collectivité, sans valeur par défaut : le tableur la rattache au levier de décarbonation des réseaux de chaleur, qui dépend du territoire'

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
  return readDefaultGasDecarbonation({ dataSource: context.dataSource, year: projection.anneeHorizon }).andThen(
    (defaultGasShare) =>
      combineEnergyMixes({ territory, parameters, projection, defaultGasShare, context }).map((energy) => {
        const evolutionReduction = sum(energy.reductions)
        return {
          evolution: {
            ...energy.fields,
            horizonYear: projection.anneeHorizon.toFixed(),
            totalReduction: toOutput(toBig(reduction.toFixed()).plus(evolutionReduction)),
          },
          appliedAssumptions: energy.appliedAssumptions,
        }
      }),
  )
}

export { combineAgricultureEvolution }
