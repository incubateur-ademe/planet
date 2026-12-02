import { describe, expect, it } from 'vitest'
import { toBig } from './big-number.ts'
import {
  calculateArtificialisationEmissionFactor,
  calculateForestSinkDecline,
  calculateGrasslandConversionEmissionFactor,
  calculateHedgeRemovalEmissions,
  calculateNationalSinkDecline,
  calculateWetlandDestructionEmissionFactor,
  type ConversionAreas,
  type InverseConversionFactors,
} from './utcatf-evolution.ts'

const AREAS: ConversionAreas = {
  cropland: toBig('100'),
  woodedGrassland: toBig('10'),
  herbaceousGrassland: toBig('20'),
  shrubGrassland: toBig('10'),
  forestMixed: toBig('40'),
  forestBroadleaf: toBig('20'),
  forestConifer: toBig('0'),
  forestPoplar: toBig('0'),
}

const FACTORS: InverseConversionFactors = {
  toArtificial: {
    cropland: toBig('-50'),
    woodedGrassland: toBig('-100'),
    herbaceousGrassland: toBig('-80'),
    shrubGrassland: toBig('-90'),
    forestMixed: toBig('-200'),
    forestBroadleaf: toBig('-300'),
    forestConifer: toBig('-250'),
    forestPoplar: toBig('-0'),
  },
  wetlandToGrassland: { wooded: toBig('40'), herbaceous: toBig('-30'), shrub: toBig('-10') },
  grasslandToCropland: { wooded: toBig('-300'), herbaceous: toBig('-100'), shrub: toBig('-200') },
}

describe('calculateArtificialisationEmissionFactor', () => {
  it('moyenne les flux vers l’artificialisation par surface de culture, de prairie et de forêt : 22 500 ÷ 200 = 112,5 tCO2e par ha', () => {
    expect(calculateArtificialisationEmissionFactor({ areas: AREAS, factors: FACTORS }).toFixed()).toBe('112.5')
  })

  it('renvoie 0 sans aucune surface, plutôt qu’une division par zéro', () => {
    const noAreas = Object.fromEntries(Object.keys(AREAS).map((key) => [key, toBig('0')])) as unknown as ConversionAreas
    expect(calculateArtificialisationEmissionFactor({ areas: noAreas, factors: FACTORS }).toFixed()).toBe('0')
  })
})

describe('calculateWetlandDestructionEmissionFactor', () => {
  it('pondère par la surface des prairies et des cultures, comme la feuille SG UTCATF, la part culture à 0 : −(400 − 600 − 100) ÷ (40 + 100) ≈ 2,1429 tCO2e par ha', () => {
    expect(
      calculateWetlandDestructionEmissionFactor({ areas: AREAS, factors: FACTORS }).decimalPlaces(4).toFixed(),
    ).toBe('2.1429')
  })

  it('renvoie 0 sans prairie ni culture', () => {
    const noArea = {
      ...AREAS,
      cropland: toBig('0'),
      woodedGrassland: toBig('0'),
      herbaceousGrassland: toBig('0'),
      shrubGrassland: toBig('0'),
    }
    expect(calculateWetlandDestructionEmissionFactor({ areas: noArea, factors: FACTORS }).toFixed()).toBe('0')
  })

  it('renvoie 0 sans prairie', () => {
    const noGrassland = { ...AREAS, woodedGrassland: toBig('0'), herbaceousGrassland: toBig('0'), shrubGrassland: toBig('0') }
    expect(calculateWetlandDestructionEmissionFactor({ areas: noGrassland, factors: FACTORS }).toFixed()).toBe('0')
  })
})

describe('calculateGrasslandConversionEmissionFactor', () => {
  it('moyenne les flux prairie vers culture par surface de prairie : 7 000 ÷ 40 = 175 tCO2e par ha', () => {
    expect(calculateGrasslandConversionEmissionFactor({ areas: AREAS, factors: FACTORS }).toFixed()).toBe('175')
  })

  it('renvoie 0 sans prairie', () => {
    const noGrassland = { ...AREAS, woodedGrassland: toBig('0'), herbaceousGrassland: toBig('0'), shrubGrassland: toBig('0') }
    expect(calculateGrasslandConversionEmissionFactor({ areas: noGrassland, factors: FACTORS }).toFixed()).toBe('0')
  })
})

describe('calculateHedgeRemovalEmissions', () => {
  it('linéarise le déstockage sur 20 ans, comme le tableur : 10 km par an pendant 6 ans × 100 tC × 44 ÷ 12 ÷ 20 = 1 100 tCO2e', () => {
    expect(calculateHedgeRemovalEmissions({ removedKilometresPerYear: toBig('10'), years: toBig('6') }).toFixed()).toBe('1100')
  })

  it('est nul sans arrachage', () => {
    expect(calculateHedgeRemovalEmissions({ removedKilometresPerYear: toBig('0'), years: toBig('6') }).toFixed()).toBe('0')
  })

  it('plafonne à 20 années d’arrachage, une haie ayant fini de déstocker au bout de 20 ans : 26 ans comptent pour 20, soit 3 666,67 tCO2e par an pour 10 km', () => {
    expect(
      calculateHedgeRemovalEmissions({ removedKilometresPerYear: toBig('10'), years: toBig('26') }).decimalPlaces(2).toFixed(),
    ).toBe('3666.67')
  })

  it('est nul sur une durée nulle : horizon égal à la référence', () => {
    expect(calculateHedgeRemovalEmissions({ removedKilometresPerYear: toBig('10'), years: toBig('0') }).toFixed()).toBe('0')
  })
})

describe('calculateNationalSinkDecline', () => {
  const INPUT = {
    sinkReference: toBig('-64'),
    sinkHorizon: toBig('-35'),
    harvestReference: toBig('80'),
    harvestHorizon: toBig('85'),
  }

  it('retranche la hausse des prélèvements de la chute du puits, en tonnes : (29 − 5) Mt = 24 000 000 t', () => {
    expect(calculateNationalSinkDecline(INPUT).toFixed()).toBe('24000000')
  })

  it('donne une valeur négative quand le puits se renforce : de −35 à −64 Mt, prélèvements stables', () => {
    expect(
      calculateNationalSinkDecline({ ...INPUT, sinkReference: toBig('-35'), sinkHorizon: toBig('-64'), harvestHorizon: toBig('80') }).toFixed(),
    ).toBe('-29000000')
  })
})

describe('calculateForestSinkDecline', () => {
  const INPUT = {
    nationalDecline: toBig('24000000'),
    newForests: toBig('1000000'),
    territoryForestHectares: toBig('60'),
    nationalForestHectares: toBig('6000000'),
  }

  it('déduit les nouvelles forêts de la chute nationale puis la ramène au territoire : (24 Mt − 1 Mt) × 60 ÷ 6 000 000 = 230 t', () => {
    expect(calculateForestSinkDecline(INPUT).toFixed()).toBe('230')
  })

  it('donne une émission négative quand le puits se renforce : −29 Mt sans nouvelles forêts', () => {
    expect(calculateForestSinkDecline({ ...INPUT, nationalDecline: toBig('-29000000'), newForests: toBig('0') }).toFixed()).toBe(
      '-290',
    )
  })

  it('est nul sans forêt nationale, plutôt qu’une division par zéro', () => {
    expect(calculateForestSinkDecline({ ...INPUT, nationalForestHectares: toBig('0') }).toFixed()).toBe('0')
  })
})
