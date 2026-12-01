import {
  calculateWasteEmissions,
  calculateWasteEmissionsReduction,
  scaleWasteTreatment,
  type WasteTypeTreatment,
} from '../domain/waste-treatment.ts'
import { applyDechetsModeDeTraitement } from '../levers/dechets-mode-de-traitement/index.ts'
import { applyDechetsSobriete } from '../levers/dechets-sobriete/index.ts'
import { chainStages, toOutput, type Stage } from './chain-stages.ts'
import type { LeverCombination } from './combination.ts'
import { projectPopulation } from './project-population.ts'
import type { ScenarioDechetsRequest } from './scenario-dechets-request.ts'

type WasteStage = Stage<readonly WasteTypeTreatment[]>

function toStages(parameters: ScenarioDechetsRequest['parameters']): readonly WasteStage[] {
  const { modeDeTraitement, sobriete } = parameters
  const modeStages: readonly WasteStage[] =
    modeDeTraitement === undefined
      ? []
      : [
          {
            lever: 'dechets_mode_de_traitement',
            apply: (wasteTypes) =>
              applyDechetsModeDeTraitement({
                wasteTypes,
                shifts: {
                  storageToIncineration: modeDeTraitement.fractionStockageVersIncineration,
                  storageToMaterialRecovery: modeDeTraitement.fractionStockageVersValorisationMatiere,
                  incinerationToMaterialRecovery:
                    modeDeTraitement.fractionIncinerationVersValorisationMatiere,
                },
              }),
          },
        ]
  const sobrieteStages: readonly WasteStage[] =
    sobriete === undefined
      ? []
      : [
          {
            lever: 'dechets_sobriete',
            apply: (wasteTypes) => applyDechetsSobriete({ wasteTypes, reductions: sobriete }),
          },
        ]
  return [...modeStages, ...sobrieteStages]
}

function combineWasteLevers({
  wasteTypes,
  parameters,
}: {
  wasteTypes: readonly WasteTypeTreatment[]
  parameters: ScenarioDechetsRequest['parameters']
}): LeverCombination {
  const chain = chainStages({
    initial: wasteTypes,
    stages: toStages(parameters),
    calculateReduction: calculateWasteEmissionsReduction,
  })
  const totalReduction = calculateWasteEmissionsReduction({ before: wasteTypes, after: chain.final })
  const combination: LeverCombination = {
    baselineEmissions: toOutput(calculateWasteEmissions(wasteTypes)),
    reduction: toOutput(totalReduction),
    steps: chain.steps,
  }
  const { projection } = parameters
  if (projection === undefined) return combination
  return {
    ...combination,
    projection: {
      horizonYear: projection.anneeHorizon.toFixed(),
      ...projectPopulation({
        initial: wasteTypes,
        final: chain.final,
        evolution: projection.evolutionPopulation,
        scale: ({ state, factor }) => scaleWasteTreatment({ wasteTypes: state, factor }),
        calculateEmissions: calculateWasteEmissions,
        calculateReduction: calculateWasteEmissionsReduction,
      }),
    },
  }
}

export { combineWasteLevers }
