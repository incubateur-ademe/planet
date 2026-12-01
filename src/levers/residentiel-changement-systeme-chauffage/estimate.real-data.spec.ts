import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createEstimationContext } from '../../application/estimate/create-estimation-context.ts'
import { sum, toBig } from '../../domain/big-number.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'
import { createCsvDataSource } from '../../infrastructure/csv/csv-data-source.ts'
import { estimate } from './estimate.ts'
import {
  residentielChangementSystemeChauffageRequestSchema,
  type ResidentielChangementSystemeChauffageRequest,
} from './residentiel-changement-systeme-chauffage-request.ts'

type Level = ComputedLevels<'residentiel_changement_systeme_chauffage'>

const dataSource = createCsvDataSource(join(import.meta.dirname, '..', '..', '..', 'data'))
const context = createEstimationContext(dataSource)

const regions = dataSource.rows('residentiel-sobriete/regions')._unsafeUnwrap()
const departements = dataSource.rows('residentiel-sobriete/departements')._unsafeUnwrap()
const epcis = dataSource.rows('residentiel-sobriete/epcis')._unsafeUnwrap()

const TARGET = {
  fractionCibleElectricite: '0.5',
  fractionCibleGazNaturel: '0.1',
  fractionCibleFioul: '0',
  fractionCibleBois: '0.1',
  fractionCibleReseauChaleur: '0.3',
}

function toRequest({ level, code }: { level: Level; code: string }): ResidentielChangementSystemeChauffageRequest {
  const parsed = residentielChangementSystemeChauffageRequestSchema.parse({
    id: 'residentiel_changement_systeme_chauffage',
    territory: { level, code },
    parameters: TARGET,
  })
  return { ...parsed, territory: { ...parsed.territory, level } }
}

function reduction(target: { level: Level; code: string }): string {
  return estimate(toRequest(target), context)._unsafeUnwrap().reduction.toFixed()
}

describe('estimate residentiel_changement_systeme_chauffage, parts nationales SDES 2024 et rendements ADEME', () => {
  it.each([
    ['region', '84', '2418330.21'],
    ['region', '53', '744033.63'],
    ['region', '11', '3337470.95'],
    ['departement', '01', '180184.55'],
    ['departement', '35', '229685.22'],
    ['departement', '75', '567295.88'],
    ['departement', '69', '620883.98'],
    ['departement', '2A', '-1435.48'],
    ['epci', '200000172', '11513.09'],
    ['epci', '200000438', '7937.74'],
  ] as const)(
    'à une cible de 50 %% d’électricité, 10 %% de gaz, 10 %% de bois et 30 %% de réseau, le niveau %s %s évite %s tCO2e',
    (level, code, expected) => {
      expect(reduction({ level, code })).toBe(expected)
    },
  )

  it.each([
    ['sans part précisée, le mix actuel', {}, '0'],
    ['le fioul à 0', { fractionCibleFioul: '0' }, '55998.69'],
    ['le fioul à 0 et le bois à 10 %', { fractionCibleFioul: '0', fractionCibleBois: '0.1' }, '97556.8'],
  ])('Ille-et-Vilaine, %s : %s tCO2e', (_label, parameters, expected) => {
    const parsed = residentielChangementSystemeChauffageRequestSchema.parse({
      id: 'residentiel_changement_systeme_chauffage',
      territory: { level: 'departement', code: '35' },
      parameters,
    })
    const request = { ...parsed, territory: { ...parsed.territory, level: 'departement' as const } }
    expect(estimate(request, context)._unsafeUnwrap().reduction.toFixed()).toBe(expected)
  })

  it('les 13 régions évitent 18 223 490,31 tCO2e', () => {
    const reductions = regions.map((row) =>
      reduction({ level: 'region', code: row['code_region'] ?? '' }),
    )
    expect(reductions).toHaveLength(13)
    expect(sum(reductions.map((value) => toBig(value))).toFixed()).toBe('18223490.31')
  })

  it('les 96 départements évitent 18 505 766,93 tCO2e', () => {
    const reductions = departements.map((row) =>
      reduction({ level: 'departement', code: row['code_departement'] ?? '' }),
    )
    expect(reductions).toHaveLength(96)
    expect(sum(reductions.map((value) => toBig(value))).toFixed()).toBe('18505766.93')
  })

  it('1 232 des 1 255 EPCI évitent 19 829 274,16 tCO2e, les 23 EPCI d’outre-mer sans parc de logements sont refusés', () => {
    const outcomes = epcis.map((row) =>
      estimate(toRequest({ level: 'epci', code: row['code_epci'] ?? '' }), context),
    )
    const computed = outcomes.flatMap((outcome) => (outcome.isOk() ? [outcome.value.reduction] : []))
    const refused = outcomes.flatMap((outcome) => (outcome.isErr() ? [outcome.error] : []))
    expect(computed).toHaveLength(1232)
    expect(sum(computed).toFixed()).toBe('19829274.16')
    expect(refused).toHaveLength(23)
    expect(refused.every((error) => error.kind === 'missing_data')).toBe(true)
  })
})
