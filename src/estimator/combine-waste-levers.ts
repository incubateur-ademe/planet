import type BigNumber from 'bignumber.js'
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
import { toBig } from '../domain/big-number.ts'
import { detailProjection } from './detail-projection.ts'
import { deduceOutOfScopeEmissions, toInventoryAtDate, type ResolvedInventory } from './inventory-at-date.ts'
import { projectPopulation } from './project-population.ts'
import type { ScenarioDechetsRequest } from './scenario-dechets-request.ts'

// Source : élément neutre de la multiplication, pour le facteur « 1 + évolution » de la population
const ONE: BigNumber = toBig('1')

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
  inventory,
}: {
  wasteTypes: readonly WasteTypeTreatment[]
  parameters: ScenarioDechetsRequest['parameters']
  inventory: ResolvedInventory | undefined
}): LeverCombination {
  const chain = chainStages({
    initial: wasteTypes,
    stages: toStages(parameters),
    calculateReduction: calculateWasteEmissionsReduction,
  })
  const totalReduction = calculateWasteEmissionsReduction({ before: wasteTypes, after: chain.final })
  const leverScopeEmissions = calculateWasteEmissions(wasteTypes)
  const { projection } = parameters
  const combination: LeverCombination = {
    leverScopeEmissions: toOutput(leverScopeEmissions),
    ...toInventoryAtDate({ inventory, leverScopeEmissions }),
    reduction: toOutput(totalReduction),
    steps: chain.steps,
  }
  if (projection === undefined) return combination
  const outOfScopeEmissions = deduceOutOfScopeEmissions({ inventory, leverScopeEmissions })
  return {
    ...combination,
    projection: {
      horizonYear: projection.anneeHorizon.toFixed(),
      ...projectPopulation({
        initial: wasteTypes,
        final: chain.final,
        evolution: projection.evolutionPopulation,
        ...(outOfScopeEmissions === undefined ? {} : { outOfScopeEmissions, outOfScopeFactor: ONE }),
        scale: ({ state, factor }) => scaleWasteTreatment({ wasteTypes: state, factor }),
        calculateEmissions: calculateWasteEmissions,
        calculateReduction: calculateWasteEmissionsReduction,
      }),
      steps: detailProjection({
        start: chain.final,
        stages: [
          {
            evolution: 'population',
            applied: true,
            reached: scaleWasteTreatment({ wasteTypes: chain.final, factor: ONE.plus(projection.evolutionPopulation) }),
          },
        ],
        calculateReduction: calculateWasteEmissionsReduction,
      }),
    },
  }
}

export { combineWasteLevers }
