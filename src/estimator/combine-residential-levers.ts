import { ok, type Result } from 'neverthrow'
import type { InvalidRequest } from '../application/estimate/estimation-error.ts'
import type { HousingSurface } from '../domain/housing-surface.ts'
import {
  calculateResidentialEmissions,
  calculateResidentialEmissionsReduction,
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
import type { ScenarioResidentielRequest } from './scenario-residentiel-request.ts'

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
          renovatedParcFraction: renovation.renovatedParcFraction,
          housingSurfaces,
        }),
    },
  ]
}

function toRequestedShares(changement: NonNullable<ResidentialParameters['changementSystemeChauffage']>) {
  return {
    electricity: changement.targetElectricityShareFraction,
    naturalGas: changement.targetNaturalGasShareFraction,
    fuelOil: changement.targetFuelOilShareFraction,
    wood: changement.targetWoodShareFraction,
    heat: changement.targetHeatNetworkShareFraction,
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
            households: sobriete.householdsApplyingSobrietyFraction,
            consumptionReduction: sobriete.consumptionReductionFraction,
          },
        }),
    },
  ]
}

function combineResidentialLevers({
  state,
  parameters,
  housingSurfaces,
}: {
  state: ResidentialState
  parameters: ResidentialParameters
  housingSurfaces: HousingSurfaces | undefined
}): Result<LeverCombination, InvalidRequest> {
  const renovation = renovationStages({ parameters, housingSurfaces })
  const stateBeforeChange = renovation.reduce((current, stage) => stage.apply(current), state)
  return changementSystemeChauffageStages({ parameters, stateBeforeChange }).map((changement) => {
    const chain = chainStages({
      initial: state,
      stages: [...renovation, ...changement, ...sobrieteStages(parameters)],
      calculateReduction: calculateResidentialEmissionsReduction,
    })
    return {
      baselineEmissions: toOutput(calculateResidentialEmissions(state)),
      reduction: toOutput(calculateResidentialEmissionsReduction({ before: state, after: chain.final })),
      steps: chain.steps,
    }
  })
}

export { combineResidentialLevers }
