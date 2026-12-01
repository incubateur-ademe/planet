import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createEstimationContext } from '../../application/estimate/create-estimation-context.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'
import { createCsvDataSource } from '../../infrastructure/csv/csv-data-source.ts'
import { estimate } from './estimate.ts'
import {
  transportPersonnesSobrieteDeplacementsRequestSchema,
  type TransportPersonnesSobrieteDeplacementsRequest,
} from './transport-personnes-sobriete-deplacements-request.ts'

type Level = ComputedLevels<'transport_personnes_sobriete_deplacements'>

type Parameters = {
  readonly fractionReductionDistanceDomicileTravail: string
  readonly fractionFerroviaireTransportsCollectifs?: string
}

const context = createEstimationContext(
  createCsvDataSource(join(import.meta.dirname, '..', '..', '..', 'data')),
)

const TENTH_LESS: Parameters = { fractionReductionDistanceDomicileTravail: '0.1' }

function toRequest({
  level,
  code,
  parameters,
}: {
  level: Level
  code: string
  parameters: Parameters
}): TransportPersonnesSobrieteDeplacementsRequest {
  const parsed = transportPersonnesSobrieteDeplacementsRequestSchema.parse({
    id: 'transport_personnes_sobriete_deplacements',
    territory: { level, code },
    parameters,
  })
  return { ...parsed, territory: { ...parsed.territory, level } }
}

function estimation(target: { level: Level; code: string; parameters: Parameters }) {
  return estimate(toRequest(target), context)._unsafeUnwrap()
}

describe('estimate transport_personnes_sobriete_deplacements, Insee-SDES 2022 et parc SDES 2025', () => {
  it.each([
    ['region', '84', '176337.18'],
    ['region', '53', '82003.7'],
    ['region', '11', '181366.88'],
    ['departement', '69', '37262.06'],
    ['departement', '75', '21470.13'],
    ['epci', '200046977', '25588.61'],
  ] as const)(
    'à 10 %% de distance en moins, le niveau %s %s évite %s tCO2e',
    (level, code, expected) => {
      expect(estimation({ level, code, parameters: TENTH_LESS }).reduction.toFixed()).toBe(expected)
    },
  )

  it('avec 60 % de ferré saisi, la région 84 évite 172 646,92 tCO2e', () => {
    const parameters = { ...TENTH_LESS, fractionFerroviaireTransportsCollectifs: '0.6' }
    expect(estimation({ level: 'region', code: '84', parameters }).reduction.toFixed()).toBe(
      '172646.92',
    )
  })

  it.each([
    ['region', '01'],
    ['departement', '971'],
  ] as const)('refuse %s %s, outre-mer absent des données', (level, code) => {
    const request = toRequest({ level, code, parameters: TENTH_LESS })
    expect(estimate(request, context)._unsafeUnwrapErr()).toMatchObject({ kind: 'missing_data' })
  })
})
