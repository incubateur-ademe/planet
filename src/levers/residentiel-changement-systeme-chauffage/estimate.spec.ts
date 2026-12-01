import { describe, expect, it } from 'vitest'
import { createEstimationContext } from '../../application/estimate/create-estimation-context.ts'
import type { DataRow } from '../../domain/data-source.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'
import { createTemporaryCsvDataSource } from '../../testing/temporary-csv-data-source.ts'
import { estimate } from './estimate.ts'
import {
  residentielChangementSystemeChauffageRequestSchema,
  type ResidentielChangementSystemeChauffageRequest,
} from './residentiel-changement-systeme-chauffage-request.ts'

type Level = ComputedLevels<'residentiel_changement_systeme_chauffage'>

type TargetShares = {
  readonly fractionCibleElectricite: string
  readonly fractionCibleGazNaturel: string
  readonly fractionCibleFioul: string
  readonly fractionCibleBois: string
  readonly fractionCibleReseauChaleur: string
}

const TARGET: TargetShares = {
  fractionCibleElectricite: '0.5',
  fractionCibleGazNaturel: '0.1',
  fractionCibleFioul: '0',
  fractionCibleBois: '0.1',
  fractionCibleReseauChaleur: '0.3',
}

const HOUSING_TYPES = ['house', 'private_apartment', 'social_apartment']

const CONSTRUCTION_PERIODS = ['before_1971', '1971_to_2005', 'after_2005']

function housingSurfaces(): DataRow {
  const zeros = HOUSING_TYPES.flatMap((type) =>
    CONSTRUCTION_PERIODS.flatMap((period): [string, string][] => [
      [`housing_m2_${type}_fuel_oil_${period}`, '0'],
      [`housing_m2_${type}_lpg_${period}`, '0'],
    ]),
  )
  const row: Record<string, string> = Object.fromEntries(zeros)
  return { ...row, housing_m2_house_fuel_oil_before_1971: '400', housing_m2_house_lpg_before_1971: '200' }
}

const dataSource = createTemporaryCsvDataSource({
  'territoires/communes': {
    keyColumn: 'code_commune',
    rows: [
      { code_commune: '01001', code_epci: '200000001', code_departement: '01', code_region: '84' },
      { code_commune: '01002', code_epci: '200000001', code_departement: '01', code_region: '84' },
      { code_commune: '69001', code_epci: '200000002', code_departement: '69', code_region: '84' },
    ],
  },
  'residentiel-sobriete/regions': {
    keyColumn: 'code_region',
    level: 'region',
    rows: [
      {
        code_region: '84',
        electricity_gwh: '10',
        natural_gas_gwh: '4',
        fuel_oil_gwh: '20',
        lpg_gwh: '5',
        heat_gwh: '3',
      },
    ],
  },
  'residentiel-sobriete/departements': {
    keyColumn: 'code_departement',
    level: 'departement',
    rows: [
      {
        code_departement: '01',
        electricity_mwh: '2000',
        natural_gas_mwh: '500',
        fuel_oil_mwh: '1000',
        lpg_mwh: '400',
      },
    ],
  },
  'residentiel-sobriete/epcis': {
    keyColumn: 'code_epci',
    level: 'epci',
    rows: [{ code_epci: '200000001', electricity_mwh: '2000', natural_gas_mwh: '500' }],
  },
  'residentiel-logements/logements-epci-departement': {
    keyColumn: 'epci_departement',
    rows: [
      {
        epci_departement: '200000001-01',
        code_epci: '200000001',
        code_departement: '01',
        ...housingSurfaces(),
      },
    ],
  },
  'residentiel-logements/logements-departement': {
    keyColumn: 'code_departement',
    level: 'departement',
    rows: [{ code_departement: '01', ...housingSurfaces() }],
  },
  'residentiel-sobriete/heat-networks': {
    keyColumn: 'network_id',
    rows: [
      { network_id: 'A', commune_code: '01001', delivered_mwh: '1000', emission_factor_kg_per_kwh: '0.1' },
      { network_id: 'B', commune_code: '69001', delivered_mwh: '500', emission_factor_kg_per_kwh: '0.2' },
      { network_id: 'C', commune_code: '01002', delivered_mwh: '3000', emission_factor_kg_per_kwh: '0.2' },
    ],
  },
})

const context = createEstimationContext(dataSource)

function requestWith(
  level: Level,
  code: string,
  parameters: Readonly<Record<string, string>>,
): ResidentielChangementSystemeChauffageRequest {
  const parsed = residentielChangementSystemeChauffageRequestSchema.parse({
    id: 'residentiel_changement_systeme_chauffage',
    territory: { level, code },
    parameters,
  })
  return { ...parsed, territory: { ...parsed.territory, level } }
}

function request(level: Level, code: string): ResidentielChangementSystemeChauffageRequest {
  const parsed = residentielChangementSystemeChauffageRequestSchema.parse({
    id: 'residentiel_changement_systeme_chauffage',
    territory: { level, code },
    parameters: TARGET,
  })
  return { ...parsed, territory: { ...parsed.territory, level } }
}

describe('estimate, residentiel_changement_systeme_chauffage', () => {
  it.each([
    ['la région 84', 'region', '84', '4457.75'],
    ['le département 01', 'departement', '01', '541.43'],
    ['l’EPCI 200000001, qui couvre tout le département 01', 'epci', '200000001', '541.43'],
  ] as const)('évite pour %s : %s tCO2e par an', (_label, level, code, expected) => {
    expect(estimate(request(level, code), context)._unsafeUnwrap().reduction.toFixed()).toBe(expected)
  })

  it.each([
    ['sans part précisée, le mix actuel : seul le gain de rendement des appareils rénovés', {}, '61.87'],
    ['le fioul à 0, les autres parts proportionnelles au mix actuel', { fractionCibleFioul: '0' }, '169.57'],
    [
      'le fioul à 0 et le bois à 10 %',
      { fractionCibleFioul: '0', fractionCibleBois: '0.1' },
      '262.03',
    ],
  ])('départ 01 : %s', (_label, parameters, expected) => {
    const result = estimate(requestWith('departement', '01', parameters), context)._unsafeUnwrap()
    expect({
      reduction: result.reduction.toFixed(),
      assumptions: Object.keys(result.appliedAssumptions),
    }).toEqual({ reduction: expected, assumptions: ['nationalHeatingShares', 'unspecifiedTargetShares'] })
  })

  it('n’émet pas l’hypothèse des parts non précisées quand les cinq parts sont données', () => {
    const { appliedAssumptions } = estimate(request('departement', '01'), context)._unsafeUnwrap()
    expect(Object.keys(appliedAssumptions)).toEqual(['nationalHeatingShares'])
  })

  it('une seule part non précisée prend tout le reste : le bois à 20 %, 346,83 tCO2e', () => {
    const parameters = {
      fractionCibleElectricite: '0.3',
      fractionCibleGazNaturel: '0.3',
      fractionCibleFioul: '0.1',
      fractionCibleReseauChaleur: '0.1',
    }
    expect(
      estimate(requestWith('departement', '01', parameters), context)._unsafeUnwrap().reduction.toFixed(),
    ).toBe('346.83')
  })

  it('déclare la part nationale du chauffage comme hypothèse appliquée', () => {
    const { appliedAssumptions } = estimate(request('departement', '01'), context)._unsafeUnwrap()
    expect(Object.keys(appliedAssumptions)).toEqual(['nationalHeatingShares'])
    expect(appliedAssumptions['nationalHeatingShares']?.limit).toContain('La consommation de GPL est laissée inchangée')
  })

  it('refuse un département absent des données', () => {
    expect(estimate(request('departement', '99'), context)._unsafeUnwrapErr()).toMatchObject({
      kind: 'unknown_territory',
    })
  })

  it('refuse un EPCI sans consommation', () => {
    expect(estimate(request('epci', '200000002'), context)._unsafeUnwrapErr()).toMatchObject({
      kind: 'missing_data',
      dataset: 'residentiel-sobriete/epcis',
    })
  })
})

describe('residentielChangementSystemeChauffageRequestSchema', () => {
  function parse(parameters: Record<string, string>) {
    return residentielChangementSystemeChauffageRequestSchema.safeParse({
      id: 'residentiel_changement_systeme_chauffage',
      territory: { level: 'departement', code: '01' },
      parameters,
    })
  }

  it('accepte cinq parts qui font 100 %', () => {
    expect(parse(TARGET).success).toBe(true)
  })

  it('accepte cinq parts dont le total est inférieur à 100 % : l’autoconsommation efface une part de la consommation (doc 8.2.5)', () => {
    expect(parse({ ...TARGET, fractionCibleBois: '0' }).success).toBe(true)
  })

  it('évite davantage avec un mix cible de 90 % sans gaz qu’avec 10 % de gaz : les 10 % effacés ne consomment plus', () => {
    const whole = estimate(request('departement', '01'), context)._unsafeUnwrap().reduction
    const partial = estimate(requestWith('departement', '01', { ...TARGET, fractionCibleGazNaturel: '0' }), context)._unsafeUnwrap().reduction
    expect(partial.isGreaterThan(whole)).toBe(true)
  })

  it('accepte des parts partielles dont la somme ne dépasse pas 100 %', () => {
    expect(parse({ fractionCibleFioul: '0' }).success).toBe(true)
    expect(parse({}).success).toBe(true)
  })

  it('refuse des parts partielles dont la somme dépasse 100 %', () => {
    const result = parse({ fractionCibleFioul: '0.6', fractionCibleBois: '0.5' })
    expect(result.error?.issues[0]).toMatchObject({
      path: ['parameters'],
      message: 'les parts cibles données doivent faire au plus 1 ensemble, par exemple 0.5, 0.2 et 0.1',
    })
  })

  it('refuse une part hors de 0 à 1 sans masquer l’erreur par celle de la somme', () => {
    const result = parse({ ...TARGET, fractionCibleBois: '1.5' })
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual([
      'parameters.fractionCibleBois',
    ])
  })
})
