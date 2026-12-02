import { describe, expect, it } from 'vitest'
import { toBig } from '../domain/big-number.ts'
import type { DataRow } from '../domain/data-source.ts'
import { territoryCodeSchema } from '../domain/territory.ts'
import { quantity } from '../domain/units.ts'
import { createTemporaryCsvDataSource } from '../testing/temporary-csv-data-source.ts'
import { combineUtcatfEvolution } from './combine-utcatf-evolution.ts'

const SURFACES_84: DataRow = {
  code_region: '84',
  cropland_ha: '100',
  wooded_grassland_ha: '10',
  herbaceous_grassland_ha: '20',
  shrub_grassland_ha: '10',
  forest_mixed_ha: '40',
  forest_broadleaf_ha: '20',
  forest_conifer_ha: '0',
  forest_poplar_ha: '0',
}

const SURFACES_11: DataRow = { ...SURFACES_84, code_region: '11', forest_mixed_ha: '5999940', forest_broadleaf_ha: '0' }

const FACTORS_84: DataRow = {
  code_region: '84',
  cropland_to_artificial_impervious: '-50',
  wooded_grassland_to_artificial_impervious: '-100',
  herbaceous_grassland_to_artificial_impervious: '-80',
  shrub_grassland_to_artificial_impervious: '-90',
  forest_mixed_to_artificial_impervious: '-200',
  forest_broadleaf_to_artificial_impervious: '-300',
  forest_conifer_to_artificial_impervious: '-250',
  forest_poplar_to_artificial_impervious: '-150',
  wetland_to_wooded_grassland: '40',
  wetland_to_herbaceous_grassland: '-30',
  wetland_to_shrub_grassland: '-10',
  wooded_grassland_to_cropland: '-300',
  herbaceous_grassland_to_cropland: '-100',
  shrub_grassland_to_cropland: '-200',
}

function trajectory(series: string, year: string, value: string): DataRow {
  return { trajectory_id: `${series}:${year}`, series, year, value }
}

const dataSource = createTemporaryCsvDataSource({
  'occupation-des-sols/regions-surfaces': { keyColumn: 'code_region', level: 'region', rows: [SURFACES_84, SURFACES_11] },
  'occupation-des-sols/regions-facteurs': { keyColumn: 'code_region', level: 'region', rows: [FACTORS_84] },
  'snbc3-foret/trajectories': {
    keyColumn: 'trajectory_id',
    rows: [
      trajectory('forest_sink_mtco2e', '2024', '-64'),
      trajectory('forest_sink_mtco2e', '2030', '-35'),
      trajectory('harvest_mtco2', '2024', '80'),
      trajectory('harvest_mtco2', '2030', '85'),
    ],
  },
})

const TERRITORY = { level: 'region' as const, code: territoryCodeSchema.parse('84') }

const ALL_RATES = {
  anneeHorizon: toBig('2030'),
  kilometresHaiesArrachesParAn: quantity<'Kilometres'>('10'),
  hectaresArtificialisesParAn: quantity<'HectaresPerYear'>('5'),
  hectaresArtificialisationEviteeParAn: quantity<'HectaresPerYear'>('2'),
  hectaresZonesHumidesDetruitesParAn: quantity<'HectaresPerYear'>('3'),
  hectaresDestructionZonesHumidesEviteeParAn: quantity<'HectaresPerYear'>('1'),
  hectaresPrairiesRetourneesParAn: quantity<'HectaresPerYear'>('4'),
  hectaresPrairiesPreserveesParAn: quantity<'HectaresPerYear'>('1'),
  tonnesCo2eNouvellesForetsParAn: quantity<'TonnesCo2ePerYear'>('1000000'),
}

function evolutionOf(projection: Parameters<typeof combineUtcatfEvolution>[0]['projection'], reduction = '1000') {
  return combineUtcatfEvolution({ dataSource, territory: TERRITORY, projection, reduction: toBig(reduction) })._unsafeUnwrap()
}

describe('combineUtcatfEvolution', () => {
  it('calcule chaque composante sur 6 ans : arrachage 1 100, artificialisation 3 375, évitée −1 350, zones humides 38,57, évitée −12,86, prairies 4 200, préservées −1 050, puits 230', () => {
    expect(evolutionOf(ALL_RATES).evolution.emissions).toEqual({
      hedgeRemoval: '1100',
      artificialisation: '3375',
      artificialisationAvoided: '-1350',
      wetlandDestruction: '38.57',
      wetlandDestructionAvoided: '-12.86',
      grasslandConversion: '4200',
      grasslandPreservation: '-1050',
      forestSinkDecline: '230',
    })
  })

  it('additionne les émissions nettes et les retranche de la réduction des leviers : 6 530,71 et 1 000 − 6 530,71 = −5 530,71', () => {
    const { evolution } = evolutionOf(ALL_RATES)
    expect([evolution.referenceYear, evolution.horizonYear, evolution.netEmissions, evolution.netBalance]).toEqual([
      '2024',
      '2030',
      '6530.71',
      '-5530.71',
    ])
  })

  it('ne garde que le puits forestier sans rythme saisi : 230 tCO2e avec la déduction des nouvelles forêts', () => {
    const { evolution } = evolutionOf({
      anneeHorizon: toBig('2030'),
      tonnesCo2eNouvellesForetsParAn: quantity<'TonnesCo2ePerYear'>('1000000'),
    })
    expect([evolution.emissions.artificialisation, evolution.emissions.forestSinkDecline, evolution.netEmissions]).toEqual([
      '0',
      '230',
      '230',
    ])
  })

  it('sans nouvelles forêts, la chute nette du puits est (29 − 5) Mt ramenée au territoire : 240 tCO2e', () => {
    const { evolution } = evolutionOf({ anneeHorizon: toBig('2030') })
    expect(evolution.emissions.forestSinkDecline).toBe('240')
  })

  it('prend l’année de référence saisie : référence et horizon identiques ne donnent aucune émission', () => {
    const { evolution } = evolutionOf({
      ...ALL_RATES,
      tonnesCo2eNouvellesForetsParAn: quantity<'TonnesCo2ePerYear'>('0'),
      anneeReference: toBig('2030'),
    })
    expect(evolution.emissions).toEqual({
      hedgeRemoval: '0',
      artificialisation: '0',
      artificialisationAvoided: '0',
      wetlandDestruction: '0',
      wetlandDestructionAvoided: '0',
      grasslandConversion: '0',
      grasslandPreservation: '0',
      forestSinkDecline: '0',
    })
  })

  it('remplace la chute nationale de la SNBC3 par la valeur saisie : 12 000 000 t × 60 ÷ 6 000 000 = 120 tCO2e', () => {
    const { evolution } = evolutionOf({
      anneeHorizon: toBig('2030'),
      chutePuitsForestierNationaleTonnesCo2eParAn: quantity<'TonnesCo2ePerYear'>('12000000'),
    })
    expect(evolution.emissions.forestSinkDecline).toBe('120')
  })

  it('déduit les nouvelles forêts de la chute saisie : (12 000 000 − 1 000 000) t × 60 ÷ 6 000 000 = 110 tCO2e', () => {
    const { evolution } = evolutionOf({
      anneeHorizon: toBig('2030'),
      chutePuitsForestierNationaleTonnesCo2eParAn: quantity<'TonnesCo2ePerYear'>('12000000'),
      tonnesCo2eNouvellesForetsParAn: quantity<'TonnesCo2ePerYear'>('1000000'),
    })
    expect(evolution.emissions.forestSinkDecline).toBe('110')
  })

  it('ne lit pas la trajectoire de la SNBC3 quand la chute est saisie : un horizon hors du jeu est accepté', () => {
    const result = combineUtcatfEvolution({
      dataSource,
      territory: TERRITORY,
      projection: {
        anneeHorizon: toBig('2060'),
        chutePuitsForestierNationaleTonnesCo2eParAn: quantity<'TonnesCo2ePerYear'>('12000000'),
      },
      reduction: toBig('0'),
    })
    expect(result.isOk()).toBe(true)
  })

  it('annonce la valeur saisie à la place de celle de la SNBC3', () => {
    const { appliedAssumptions } = evolutionOf({
      anneeHorizon: toBig('2030'),
      chutePuitsForestierNationaleTonnesCo2eParAn: quantity<'TonnesCo2ePerYear'>('12000000'),
    })
    expect(appliedAssumptions['forestSinkDecline']?.source).toContain('Valeur saisie')
  })

  it('annonce les hypothèses de la projection, dont la source SNBC du puits et l’année de référence', () => {
    const { appliedAssumptions } = evolutionOf(ALL_RATES)
    expect(Object.keys(appliedAssumptions)).toEqual([
      'forestSinkDecline',
      'artificialSoilType',
      'wetlandToCropland',
      'hedgeRemovalKinetics',
    ])
    expect(appliedAssumptions['forestSinkDecline']?.source).toContain('SNBC3')
  })

  it('refuse un horizon hors de la trajectoire du puits : 2060 ne figure pas dans le jeu', () => {
    expect(
      combineUtcatfEvolution({
        dataSource,
        territory: TERRITORY,
        projection: { anneeHorizon: toBig('2060') },
        reduction: toBig('0'),
      })._unsafeUnwrapErr(),
    ).toMatchObject({ kind: 'invalid_dataset' })
  })
})
