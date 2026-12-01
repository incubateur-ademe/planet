import type { Result } from 'neverthrow'
import type { EstimationContext } from '../../application/estimate/estimation-context.ts'
import { ensureLevelComputed } from '../../application/estimate/ensure-level-computed.ts'
import type { EstimationError } from '../../application/estimate/estimation-error.ts'
import type { Level, Territory } from '../../domain/territory.ts'
import type { TonnesCo2ePerYear } from '../../domain/units.ts'
import { calculateRemainingEntericEmissions } from './calculate-remaining-enteric-emissions.ts'
import { readLivestockHeadcount } from './data/read-livestock-headcount.ts'
import type { ElevageDurableRequest } from './elevage-durable-request.ts'
import { toAnimalChanges } from './to-animal-changes.ts'

type RequestedAnimals = ElevageDurableRequest['parameters']['animaux']

function readRemainingEntericEmissions({
  territory,
  animals,
  context,
}: {
  territory: Territory<Level>
  animals: RequestedAnimals | undefined
  context: EstimationContext
}): Result<TonnesCo2ePerYear, EstimationError> {
  return ensureLevelComputed({ lever: 'elevage_durable', level: territory.level }).andThen((level) =>
    readLivestockHeadcount({ dataSource: context.dataSource, territory: { ...territory, level } }).map((headcount) =>
      calculateRemainingEntericEmissions({
        headcount,
        changes: animals === undefined ? [] : toAnimalChanges({ animals, headcount }),
      }),
    ),
  )
}

export { readRemainingEntericEmissions }
