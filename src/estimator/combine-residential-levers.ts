import type BigNumber from 'bignumber.js'
import { ok, type Result } from 'neverthrow'
import { toBig } from '../domain/big-number.ts'
import type { InvalidRequest } from '../application/estimate/estimation-error.ts'
import type { HousingSurface } from '../domain/housing-surface.ts'
import {
  calculateResidentialEmissions,
  evolveResidentialState,
  calculateResidentialEmissionsReduction,
  scaleResidentialConsumption,
  toResidentialConsumption,
  type ResidentialState,
} from '../domain/residential-energy.ts'
import type { ResidentialEnergyVector } from '../domain/residential-heating-shares.ts'
import {
  applyResidentielChangementSystemeChauffage,
  calculateCurrentUsefulShares,
  resolveTargetShares,
} from '../levers/residentiel-changement-systeme-chauffage/index.ts'
import { applyResidentielRenovation } from '../levers/residentiel-renovation/index.ts'
import { applyResidentielSobriete } from '../levers/residentiel-sobriete/index.ts'
import { chainStages, toOutput, type Stage } from './chain-stages.ts'
import type { LeverCombination } from './combination.ts'
import { decarbonationAt, NO_DECARBONATION } from './decarbonation-at-year.ts'
import { projectPopulation } from './project-population.ts'
import type { ScenarioResidentielRequest } from './scenario-residentiel-request.ts'

// Source : élément neutre de la multiplication, pour le facteur « 1 + évolution » des m² par habitant
const ONE: BigNumber = toBig('1')

// Source : choix de conception, non validé : sans évolution saisie des m² par habitant, la surface par habitant reste constante
const NO_SURFACE_EVOLUTION: BigNumber = toBig('0')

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
          renovatedParcFraction: renovation.fractionParcRenove,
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
}: {
  parameters: ResidentialParameters
  stateBeforeChange: ResidentialState
}): Result<readonly ResidentialStage[], InvalidRequest> {
  const { changementSystemeChauffage } = parameters
  if (changementSystemeChauffage === undefined) return ok([])
  return resolveTargetShares({
    requested: toRequestedShares(changementSystemeChauffage),
    current: calculateCurrentUsefulShares(toResidentialConsumption(stateBeforeChange)),
  }).map((targetShares) => [
    {
      lever: 'residentiel_changement_systeme_chauffage',
      apply: (state) => applyResidentielChangementSystemeChauffage({ state, targetShares }),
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
            consumptionReduction: sobriete.fractionReductionConsommation,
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
}: {
  state: ResidentialState
  parameters: ResidentialParameters
  housingSurfaces: HousingSurfaces | undefined
  defaultGasFactorReduction: BigNumber
}): Result<LeverCombination, InvalidRequest> {
  const renovation = renovationStages({ parameters, housingSurfaces })
  const stateBeforeChange = renovation.reduce((current, stage) => stage.apply(current), state)
  return changementSystemeChauffageStages({ parameters, stateBeforeChange }).map((changement) => {
    const chain = chainStages({
      initial: state,
      stages: [...renovation, ...changement, ...sobrieteStages(parameters)],
      calculateReduction: calculateResidentialEmissionsReduction,
    })
    const combination: LeverCombination = {
      baselineEmissions: toOutput(calculateResidentialEmissions(state)),
      reduction: toOutput(calculateResidentialEmissionsReduction({ before: state, after: chain.final })),
      steps: chain.steps,
    }
    const { projection } = parameters
    if (projection === undefined) return combination
    const surfaceFactor = ONE.plus(projection.evolutionSurfaceParHabitant ?? NO_SURFACE_EVOLUTION)
    const { anneeHorizon, decarbonationElectricite, decarbonationGaz } = projection
    const evolution = {
      electricityFactorReduction:
        decarbonationElectricite === undefined
          ? NO_DECARBONATION
          : decarbonationAt({ decarbonation: decarbonationElectricite, year: anneeHorizon }),
      naturalGasFactorReduction:
        decarbonationGaz === undefined
          ? defaultGasFactorReduction
          : decarbonationAt({ decarbonation: decarbonationGaz, year: anneeHorizon }),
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
          ...(projection.emissionsHorsPerimetre === undefined
            ? {}
            : { outOfScopeEmissions: projection.emissionsHorsPerimetre }),
          scale: ({ state: toScale, factor }) =>
            evolveResidentialState({
              state: scaleResidentialConsumption({ state: toScale, factor: factor.times(surfaceFactor) }),
              evolution,
            }),
          calculateEmissions: calculateResidentialEmissions,
          calculateReduction: calculateResidentialEmissionsReduction,
        }),
        ...(projection.evolutionSurfaceParHabitant === undefined ? {} : { surfaceFactor: surfaceFactor.toFixed() }),
        horizonYear: anneeHorizon.toFixed(),
      },
    }
  })
}

export { combineResidentialLevers }
