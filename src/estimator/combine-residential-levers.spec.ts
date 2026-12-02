import { describe, expect, it } from 'vitest'
import { toBig } from '../domain/big-number.ts'
import type { HousingSurface } from '../domain/housing-surface.ts'
import { createResidentialState } from '../domain/residential-energy.ts'
import type { ResidentialEnergyVector } from '../domain/residential-heating-shares.ts'
import { quantity } from '../domain/units.ts'
import { combineResidentialLevers } from './combine-residential-levers.ts'

const STATE = createResidentialState({
  consumption: {
    electricity: quantity<'MegawattHours'>('1000'),
    naturalGas: quantity<'MegawattHours'>('2000'),
    fuelOil: quantity<'MegawattHours'>('500'),
    liquefiedPetroleumGas: quantity<'MegawattHours'>('100'),
    heat: quantity<'MegawattHours'>('300'),
  },
  heatEmissionFactor: quantity<'KgCo2ePerKwh'>('0.1'),
})

const SURFACE: HousingSurface = {
  total: quantity<'SquareMetres'>('1000'),
  eligibleShare: quantity<'Fraction'>('1'),
}

const SURFACES: Readonly<Record<ResidentialEnergyVector, HousingSurface>> = {
  electricity: SURFACE,
  naturalGas: SURFACE,
  fuelOil: SURFACE,
  liquefiedPetroleumGas: SURFACE,
  heat: SURFACE,
}

const RENOVATION = { fractionParcRenove: quantity<'Fraction'>('0.5') }

const CHANGEMENT = {
  fractionCibleElectricite: quantity<'Fraction'>('0.5'),
  fractionCibleGazNaturel: quantity<'Fraction'>('0.2'),
  fractionCibleFioul: quantity<'Fraction'>('0'),
  fractionCibleBois: quantity<'Fraction'>('0.1'),
  fractionCibleReseauChaleur: quantity<'Fraction'>('0.2'),
}

const SOBRIETE = {
  fractionMenagesSobres: quantity<'Fraction'>('0.5'),
  fractionReductionConsommation: quantity<'Fraction'>('0.2'),
}

describe('combineResidentialLevers', () => {
  it('enchaîne les trois leviers : 624,17 − 233,53 = 390,64 tCO2e évitées', () => {
    const result = combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: SURFACES,
      parameters: { renovation: RENOVATION, changementSystemeChauffage: CHANGEMENT, sobriete: SOBRIETE },
    })._unsafeUnwrap()
    expect(result).toEqual({
      baselineEmissions: '624.17',
      reduction: '390.64',
      steps: [
        { lever: 'residentiel_renovation', reduction: '98.9', cumulativeReduction: '98.9' },
        { lever: 'residentiel_changement_systeme_chauffage', reduction: '265.8', cumulativeReduction: '364.69' },
        { lever: 'residentiel_sobriete', reduction: '25.95', cumulativeReduction: '390.64' },
      ],
    })
  })

  it('donne pour premier levier celui du levier seul : 98,9 tCO2e pour la rénovation', () => {
    const result = combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: SURFACES,
      parameters: { renovation: RENOVATION },
    })._unsafeUnwrap()
    expect(result.reduction).toBe('98.9')
  })

  it('prend pour base du changement de système le chauffage et l’ECS restant après la rénovation : 265,8 tCO2e', () => {
    const result = combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: SURFACES,
      parameters: { renovation: RENOVATION, changementSystemeChauffage: CHANGEMENT },
    })._unsafeUnwrap()
    expect(result.steps[1]).toEqual({
      lever: 'residentiel_changement_systeme_chauffage',
      reduction: '265.8',
      cumulativeReduction: '364.69',
    })
  })

  it('applique le changement de système seul : 322,18 tCO2e, contre 265,8 après la rénovation', () => {
    const result = combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: undefined,
      parameters: { changementSystemeChauffage: CHANGEMENT },
    })._unsafeUnwrap()
    expect(result.reduction).toBe('322.18')
  })

  it('applique la sobriété seule : 624,17 × 10 % = 62,42 tCO2e', () => {
    const result = combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: undefined,
      parameters: { sobriete: SOBRIETE },
    })._unsafeUnwrap()
    expect(result.reduction).toBe('62.42')
  })

  it('renvoie une réduction nulle sans levier', () => {
    expect(
      combineResidentialLevers({ state: STATE, defaultGasFactorReduction: toBig('0'), housingSurfaces: undefined, parameters: {} })._unsafeUnwrap(),
    ).toEqual({ baselineEmissions: '624.17', reduction: '0', steps: [] })
  })

  it('ignore la rénovation sans surfaces de logements', () => {
    const result = combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: undefined,
      parameters: { renovation: RENOVATION },
    })._unsafeUnwrap()
    expect(result.steps).toEqual([])
  })

  it('partage le reste quand une part cible manque : une seule part non précisée prend tout le reste', () => {
    const result = combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: undefined,
      parameters: {
        changementSystemeChauffage: { ...CHANGEMENT, fractionCibleReseauChaleur: undefined },
      },
    })._unsafeUnwrap()
    expect(result.reduction).toBe('322.18')
  })

  it('ne divise pas par zéro sur un territoire sans énergie de chauffage : réduction nulle', () => {
    const empty = createResidentialState({
      consumption: {
        electricity: quantity<'MegawattHours'>('0'),
        naturalGas: quantity<'MegawattHours'>('0'),
        fuelOil: quantity<'MegawattHours'>('0'),
        liquefiedPetroleumGas: quantity<'MegawattHours'>('0'),
        heat: quantity<'MegawattHours'>('0'),
      },
      heatEmissionFactor: quantity<'KgCo2ePerKwh'>('0'),
    })
    const result = combineResidentialLevers({
      defaultGasFactorReduction: toBig('0'),
      state: empty,
      housingSurfaces: undefined,
      parameters: { changementSystemeChauffage: { fractionCibleElectricite: quantity<'Fraction'>('0.3') } },
    })._unsafeUnwrap()
    expect(result.reduction).toBe('0')
  })

  it('refuse des parts non précisées sans usage actuel à répartir, avec l’erreur du levier', () => {
    const gasOnly = createResidentialState({
      consumption: {
        electricity: quantity<'MegawattHours'>('0'),
        naturalGas: quantity<'MegawattHours'>('1000'),
        fuelOil: quantity<'MegawattHours'>('0'),
        liquefiedPetroleumGas: quantity<'MegawattHours'>('0'),
        heat: quantity<'MegawattHours'>('0'),
      },
      heatEmissionFactor: quantity<'KgCo2ePerKwh'>('0'),
    })
    const error = combineResidentialLevers({
      defaultGasFactorReduction: toBig('0'),
      state: gasOnly,
      housingSurfaces: undefined,
      parameters: { changementSystemeChauffage: { fractionCibleGazNaturel: quantity<'Fraction'>('0.3') } },
    })._unsafeUnwrapErr()
    expect(error).toMatchObject({ kind: 'invalid_request', issues: [{ code: 'invalid_combination' }] })
  })
})

describe('combineResidentialLevers, projection', () => {
  const ALL_LEVERS = { renovation: RENOVATION, changementSystemeChauffage: CHANGEMENT, sobriete: SOBRIETE }

  function projectionOf(projection: { evolutionPopulation: string; densificationResidents?: string }) {
    const quantities = {
      evolutionPopulation: quantity<'RelativeChange'>(projection.evolutionPopulation),
      anneeHorizon: toBig('2030'),
      ...(projection.densificationResidents === undefined
        ? {}
        : { densificationResidents: quantity<'RelativeChange'>(projection.densificationResidents) }),
    }
    return combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: SURFACES,
      parameters: { ...ALL_LEVERS, projection: quantities },
    })._unsafeUnwrap()
  }

  it('applique l’évolution de la population après les leviers : +5 % donnent 245,21 tCO2e projetées et 378,96 évitées', () => {
    expect({ ...projectionOf({ evolutionPopulation: '0.05' }).projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '1.05',
      projectedEmissions: '245.21',
      netReduction: '378.96',
    })
  })

  it('divise la surface par la densification, celle des nouveaux habitants valant par défaut celle des résidents : +5 % de population et 10 % de densification donnent 233,53 × 1,05 ÷ 1,1 = 222,91 tCO2e', () => {
    expect({ ...projectionOf({ evolutionPopulation: '0.05', densificationResidents: '0.1' }).projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '1.05',
      habitedSurfaceFactor: '0.954545',
      projectedEmissions: '222.91',
      netReduction: '401.25',
    })
  })

  it('projette une baisse de population : −10 % donnent 210,18 tCO2e', () => {
    expect(projectionOf({ evolutionPopulation: '-0.1' }).projection).toMatchObject({
      populationFactor: '0.9',
      projectedEmissions: '210.18',
      netReduction: '413.99',
    })
  })

  it('ne change ni la réduction ni les étapes des leviers', () => {
    const without = combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: SURFACES,
      parameters: ALL_LEVERS,
    })._unsafeUnwrap()
    const withProjection = projectionOf({ evolutionPopulation: '0.05' })
    expect([withProjection.reduction, withProjection.steps]).toEqual([without.reduction, without.steps])
  })

  it('projette l’état de départ sans levier : 624,17 × 1,05 = 655,38 tCO2e', () => {
    const result = combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: undefined,
      parameters: { projection: { evolutionPopulation: quantity<'RelativeChange'>('0.05'), anneeHorizon: toBig('2030') } },
    })._unsafeUnwrap()
    expect(result.projection).toMatchObject({ projectedEmissions: '655.38', netReduction: '-31.21' })
  })
})


describe('combineResidentialLevers, détail de la projection (documentation, figure 8-3)', () => {
  const ALL_LEVERS = { renovation: RENOVATION, changementSystemeChauffage: CHANGEMENT, sobriete: SOBRIETE }

  function projectWith(evolutions: Record<string, string>) {
    const entered = Object.fromEntries(Object.entries(evolutions).map(([key, value]) => [key, toBig(value)]))
    return combineResidentialLevers({
      state: STATE,
      defaultGasFactorReduction: toBig('0'),
      housingSurfaces: SURFACES,
      parameters: {
        ...ALL_LEVERS,
        projection: { evolutionPopulation: quantity<'RelativeChange'>('0.05'), anneeHorizon: toBig('2030'), ...entered },
      },
    })._unsafeUnwrap()
  }

  function afterLevers(result: ReturnType<typeof projectWith>) {
    return toBig(result.baselineEmissions ?? '').minus(result.reduction)
  }

  it('détaille les évolutions comme les barres de la figure 8-3 : surface habitée, mix électrique et gazier, réseaux de chaleur, effet rebond', () => {
    const result = projectWith({
      densificationResidents: '0.1',
      decarbonationElectricite: '0.5',
      decarbonationGaz: '0.2',
      reductionFacteurChaleur: '0.1',
      effetRebond: '0.1',
    })
    expect(result.projection?.steps?.map(({ evolution }) => evolution)).toEqual([
      'habited_surface',
      'electricity_gas_mix',
      'heat_networks',
      'rebound_effect',
    ])
  })

  it('cumule jusqu’à l’écart entre les émissions après les leviers et les émissions projetées', () => {
    const result = projectWith({
      densificationResidents: '0.1',
      decarbonationElectricite: '0.5',
      decarbonationGaz: '0.2',
      reductionFacteurChaleur: '0.1',
      effetRebond: '0.1',
    })
    const last = result.projection?.steps?.at(-1)?.cumulativeReduction ?? ''
    const expected = afterLevers(result).minus(result.projection?.projectedEmissions ?? '')
    expect(toBig(last).minus(expected).abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })

  it('chiffre la surface habitée : émissions après les leviers × (1 − 1,05 ÷ 1,1)', () => {
    const result = projectWith({ densificationResidents: '0.1' })
    const [surface] = result.projection?.steps ?? []
    const expected = afterLevers(result).times(toBig('1').minus(toBig('1.05').dividedBy('1.1')))
    expect(toBig(surface?.reduction ?? '').minus(expected).abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })

  it('chiffre l’effet rebond en hausse : − émissions après les leviers × 10 %, sans autre évolution', () => {
    const result = projectWith({ effetRebond: '0.1' })
    const rebound = result.projection?.steps?.find(({ evolution }) => evolution === 'rebound_effect')
    const expected = afterLevers(result).times('-0.1')
    expect(toBig(rebound?.reduction ?? '').minus(expected).abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })

  it('n’annonce que les évolutions appliquées : la surface habitée et le mix électrique et gazier, le gaz ayant toujours la SNBC3 par défaut', () => {
    expect(projectWith({}).projection?.steps?.map(({ evolution }) => evolution)).toEqual(['habited_surface', 'electricity_gas_mix'])
  })
})
