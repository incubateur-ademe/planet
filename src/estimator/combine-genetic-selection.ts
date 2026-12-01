import type { Result } from 'neverthrow'
import type { EstimationContext } from '../application/estimate/estimation-context.ts'
import type { AppliedAssumptions } from '../application/estimate/estimate-result.ts'
import type { EstimationError } from '../application/estimate/estimation-error.ts'
import type BigNumber from 'bignumber.js'
import type { Level, Territory } from '../domain/territory.ts'
import { readRemainingEntericEmissions } from '../levers/elevage-durable/index.ts'
import { toOutput } from './chain-stages.ts'
import type { AgricultureEvolution } from './combination.ts'

type Animals = Parameters<typeof readRemainingEntericEmissions>[0]['animals']

// Source : choix de conception, non validé : hypothèse annoncée de la sélection génétique, avec sa source et sa limite
const GENETIC_SELECTION_ASSUMPTION = {
  value: 'baisse du facteur d’émission du méthane de fermentation entérique, appliquée aux émissions restantes après les leviers',
  source:
    'Feuille SG Agriculture du tableur PlanET (ligne 68) et hypothèses de la SNBC : pourcentage de 0 à 5 %, valable à l’horizon de 50 ans ; applicable aux émissions de fermentation entérique des effectifs du territoire après réduction des effectifs et des émissions entériques de elevage_durable',
  limit:
    'Le pourcentage est saisi par la collectivité, la SNBC ne le donnant pas par territoire ; les effluents (méthane et protoxyde d’azote) ne sont pas touchés',
} as const

function combineGeneticSelection({
  territory,
  animals,
  selection,
  reduction,
  context,
}: {
  territory: Territory<Level>
  animals: Animals
  selection: BigNumber
  reduction: BigNumber
  context: EstimationContext
}): Result<{ evolution: AgricultureEvolution; appliedAssumptions: AppliedAssumptions }, EstimationError> {
  return readRemainingEntericEmissions({ territory, animals, context }).map((remaining) => {
    const geneticSelectionReduction = remaining.times(selection)
    return {
      evolution: {
        remainingEntericEmissions: toOutput(remaining),
        geneticSelectionReduction: toOutput(geneticSelectionReduction),
        totalReduction: toOutput(reduction.plus(geneticSelectionReduction)),
      },
      appliedAssumptions: { geneticSelection: GENETIC_SELECTION_ASSUMPTION },
    }
  })
}

export { combineGeneticSelection }
