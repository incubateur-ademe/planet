import type BigNumber from 'bignumber.js'
import { roundOutput } from '../domain/big-number.ts'
import type { LeverId } from '../domain/lever-registry.ts'
import {
  calculateWasteEmissions,
  calculateWasteEmissionsReduction,
  type WasteTypeTreatment,
} from '../domain/waste-treatment.ts'
import { applyDechetsModeDeTraitement } from '../levers/dechets-mode-de-traitement/index.ts'
import { applyDechetsSobriete } from '../levers/dechets-sobriete/index.ts'
import type { ScenarioDechetsRequest } from './scenario-dechets-request.ts'

type CombinationStep = {
  readonly lever: LeverId
  readonly reduction: string
  readonly cumulativeReduction: string
}

type WasteCombination = {
  readonly baselineEmissions: string
  readonly reduction: string
  readonly steps: readonly CombinationStep[]
}

type WasteStage = {
  readonly lever: LeverId
  readonly apply: (wasteTypes: readonly WasteTypeTreatment[]) => readonly WasteTypeTreatment[]
}

type Progress = {
  readonly wasteTypes: readonly WasteTypeTreatment[]
  readonly steps: readonly CombinationStep[]
}

function toOutput(value: BigNumber): string {
  return roundOutput(value).toFixed()
}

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
}): WasteCombination {
  const final = toStages(parameters).reduce<Progress>(
    (progress, stage) => {
      const next = stage.apply(progress.wasteTypes)
      const stepReduction = calculateWasteEmissionsReduction({ before: progress.wasteTypes, after: next })
      const cumulativeReduction = calculateWasteEmissionsReduction({ before: wasteTypes, after: next })
      const step: CombinationStep = {
        lever: stage.lever,
        reduction: toOutput(stepReduction),
        cumulativeReduction: toOutput(cumulativeReduction),
      }
      return { wasteTypes: next, steps: [...progress.steps, step] }
    },
    { wasteTypes, steps: [] },
  )
  const totalReduction = calculateWasteEmissionsReduction({ before: wasteTypes, after: final.wasteTypes })
  return {
    baselineEmissions: toOutput(calculateWasteEmissions(wasteTypes)),
    reduction: toOutput(totalReduction),
    steps: final.steps,
  }
}

export { combineWasteLevers }
export type { CombinationStep, WasteCombination }
