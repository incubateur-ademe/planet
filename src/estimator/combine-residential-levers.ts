import type BigNumber from 'bignumber.js'
import { ok, type Result } from 'neverthrow'
import type { InvalidRequest } from '../application/estimate/estimation-error.ts'
import { calculateHabitedSurfaceFactor } from '../domain/habited-surface.ts'
import type { HousingSurface } from '../domain/housing-surface.ts'
import {
  calculateResidentialEmissions,
  evolveResidentialState,
  calculateResidentialEmissionsReduction,
  toResidentialConsumption,
  type ResidentialState,
} from '../domain/residential-energy.ts'
import type { ResidentialEnergyVector } from '../domain/residential-heating-shares.ts'
import { quantity } from '../domain/units.ts'
import {
  applyResidentielChangementSystemeChauffage,
  calculateCurrentUsefulShares,
  resolveTargetShares,
} from '../levers/residentiel-changement-systeme-chauffage/index.ts'
import { applyResidentielRenovation, resolveRenovatedFractions } from '../levers/residentiel-renovation/index.ts'
import { applyResidentielSobriete, resolveConsumptionReduction } from '../levers/residentiel-sobriete/index.ts'
import { chainStages, toOutput, type Stage } from './chain-stages.ts'
import type { LeverCombination } from './combination.ts'
import { detailResidentialProjection } from './detail-residential-projection.ts'
import { deduceOutOfScopeEmissions, toInventoryAtDate, type ResolvedInventory } from './inventory-at-date.ts'
import { NO_DECARBONATION } from './no-decarbonation.ts'
import { projectPopulation } from './project-population.ts'
import { calculateResidentialNotInInventoryEmissions } from './residential-inventory-scope.ts'
import type { ScenarioResidentielRequest } from './scenario-residentiel-request.ts'

// Source : choix de conception, non validé : sans densification saisie, la surface par habitant reste constante
const NO_DENSIFICATION = quantity<'RelativeChange'>('0')

// Source : choix de conception, non validé : précision annoncée du facteur de surface habitée, quotient sans fin exacte
const HABITED_SURFACE_FACTOR_DECIMALS = 6

type ResidentialStage = Stage<ResidentialState>

type ResidentialParameters = ScenarioResidentielRequest['parameters']

type HousingSurfaces = Readonly<Record<ResidentialEnergyVector, HousingSurface>>

function renovationStages({
  parameters,
  housingSurfaces,
}: {
  parameters: ResidentialParameters
  housingSurfaces: HousingSurfaces | undefined
}): readonly ResidentialStage[] {
  const { renovation } = parameters
  if (renovation === undefined || housingSurfaces === undefined) return []
  return [
    {
      lever: 'residentiel_renovation',
      apply: (state) =>
        applyResidentielRenovation({
          state,
          renovatedFractions: resolveRenovatedFractions(renovation),
          housingSurfaces,
        }),
    },
  ]
}

function toRequestedShares(changement: NonNullable<ResidentialParameters['changementSystemeChauffage']>) {
  return {
    electricity: changement.fractionCibleElectricite,
    naturalGas: changement.fractionCibleGazNaturel,
    fuelOil: changement.fractionCibleFioul,
    wood: changement.fractionCibleBois,
    heat: changement.fractionCibleReseauChaleur,
  }
}

function changementSystemeChauffageStages({
  parameters,
  stateBeforeChange,
  initialState,
}: {
  parameters: ResidentialParameters
  stateBeforeChange: ResidentialState
  initialState: ResidentialState
}): Result<readonly ResidentialStage[], InvalidRequest> {
  const { changementSystemeChauffage } = parameters
  if (changementSystemeChauffage === undefined) return ok([])
  const initialConsumption = toResidentialConsumption(initialState)
  return resolveTargetShares({
    requested: toRequestedShares(changementSystemeChauffage),
    current: calculateCurrentUsefulShares({
      consumption: toResidentialConsumption(stateBeforeChange),
      initialConsumption,
    }),
  }).map((targetShares) => [
    {
      lever: 'residentiel_changement_systeme_chauffage',
      apply: (state) => applyResidentielChangementSystemeChauffage({ state, targetShares, initialConsumption }),
    },
  ])
}

function sobrieteStages({ sobriete }: ResidentialParameters): readonly ResidentialStage[] {
  if (sobriete === undefined) return []
  return [
    {
      lever: 'residentiel_sobriete',
      apply: (state) =>
        applyResidentielSobriete({
          state,
          sobrietyFractions: {
            households: sobriete.fractionMenagesSobres,
            consumptionReduction: resolveConsumptionReduction(sobriete.fractionReductionConsommation),
          },
        }),
    },
  ]
}

function combineResidentialLevers({
  state,
  parameters,
  housingSurfaces,
  defaultGasFactorReduction,
  inventory,
}: {
  state: ResidentialState
  parameters: ResidentialParameters
  housingSurfaces: HousingSurfaces | undefined
  defaultGasFactorReduction: BigNumber
  inventory?: ResolvedInventory | undefined
}): Result<LeverCombination, InvalidRequest> {
  const renovation = renovationStages({ parameters, housingSurfaces })
  const stateBeforeChange = renovation.reduce((current, stage) => stage.apply(current), state)
  return changementSystemeChauffageStages({ parameters, stateBeforeChange, initialState: state }).map((changement) => {
    const chain = chainStages({
      initial: state,
      stages: [...renovation, ...changement, ...sobrieteStages(parameters)],
      calculateReduction: calculateResidentialEmissionsReduction,
    })
    const leverScopeEmissions = calculateResidentialEmissions(state)
    const notInInventoryEmissions = calculateResidentialNotInInventoryEmissions({ inventory, state })
    const { projection } = parameters
    const combination: LeverCombination = {
      leverScopeEmissions: toOutput(leverScopeEmissions),
      ...toInventoryAtDate({ inventory, leverScopeEmissions, notInInventoryEmissions }),
      reduction: toOutput(calculateResidentialEmissionsReduction({ before: state, after: chain.final })),
      steps: chain.steps,
    }
    if (projection === undefined) return combination
    const outOfScopeEmissions =
      projection.emissionsHorsPerimetre ?? deduceOutOfScopeEmissions({ inventory, leverScopeEmissions, notInInventoryEmissions })
    const residentDensification = projection.densificationResidents ?? NO_DENSIFICATION
    const habitedSurfaceFactor = calculateHabitedSurfaceFactor({
      populationEvolution: projection.evolutionPopulation,
      residentDensification,
      newcomerDensification: projection.densificationNouveauxArrivants ?? residentDensification,
    })
    const { anneeHorizon, decarbonationElectricite } = projection
    const evolution = {
      electricityFactorReduction: decarbonationElectricite ?? NO_DECARBONATION,
      naturalGasFactorReduction: defaultGasFactorReduction,
      heatFactorReduction: projection.reductionFacteurChaleur ?? NO_DECARBONATION,
      reboundIncrease: projection.effetRebond ?? NO_DECARBONATION,
    }
    return {
      ...combination,
      projection: {
        ...projectPopulation({
          initial: state,
          final: chain.final,
          evolution: projection.evolutionPopulation,
          ...(outOfScopeEmissions === undefined ? {} : { outOfScopeEmissions }),
          scale: ({ state: toScale }) =>
            evolveResidentialState({ state: toScale, scaleFactor: habitedSurfaceFactor, evolution }),
          calculateEmissions: calculateResidentialEmissions,
          calculateReduction: calculateResidentialEmissionsReduction,
        }),
        ...(projection.densificationResidents === undefined && projection.densificationNouveauxArrivants === undefined
          ? {}
          : { habitedSurfaceFactor: habitedSurfaceFactor.decimalPlaces(HABITED_SURFACE_FACTOR_DECIMALS).toFixed() }),
        steps: detailResidentialProjection({
          afterLevers: chain.final,
          habitedSurfaceFactor,
          evolution,
          entered: {
            heat: projection.reductionFacteurChaleur !== undefined,
            rebound: projection.effetRebond !== undefined,
          },
        }),
        horizonYear: anneeHorizon.toFixed(),
      },
    }
  })
}

export { combineResidentialLevers }
