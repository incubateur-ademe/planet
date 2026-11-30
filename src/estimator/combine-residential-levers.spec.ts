import { describe, expect, it } from 'vitest'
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

const RENOVATION = { renovatedParcFraction: quantity<'Fraction'>('0.5') }

const CHANGEMENT = {
  targetElectricityShareFraction: quantity<'Fraction'>('0.5'),
  targetNaturalGasShareFraction: quantity<'Fraction'>('0.2'),
  targetFuelOilShareFraction: quantity<'Fraction'>('0'),
  targetWoodShareFraction: quantity<'Fraction'>('0.1'),
  targetHeatNetworkShareFraction: quantity<'Fraction'>('0.2'),
}

const SOBRIETE = {
  householdsApplyingSobrietyFraction: quantity<'Fraction'>('0.5'),
  consumptionReductionFraction: quantity<'Fraction'>('0.2'),
}

describe('combineResidentialLevers', () => {
  it('enchaîne les trois leviers : 624,17 − 213,85 = 410,32 tCO2e évitées', () => {
    const result = combineResidentialLevers({
      state: STATE,
      housingSurfaces: SURFACES,
      parameters: { renovation: RENOVATION, changementSystemeChauffage: CHANGEMENT, sobriete: SOBRIETE },
    })._unsafeUnwrap()
    expect(result).toEqual({
      baselineEmissions: '624.17',
      reduction: '410.32',
      steps: [
        { lever: 'residentiel_renovation', reduction: '98.9', cumulativeReduction: '98.9' },
        { lever: 'residentiel_changement_systeme_chauffage', reduction: '287.67', cumulativeReduction: '386.56' },
        { lever: 'residentiel_sobriete', reduction: '23.76', cumulativeReduction: '410.32' },
      ],
    })
  })

  it('donne pour premier levier celui du levier seul : 98,9 tCO2e pour la rénovation', () => {
    const result = combineResidentialLevers({
      state: STATE,
      housingSurfaces: SURFACES,
      parameters: { renovation: RENOVATION },
    })._unsafeUnwrap()
    expect(result.reduction).toBe('98.9')
  })

  it('applique le changement de système seul : 346,91 tCO2e, contre 287,67 après la rénovation', () => {
    const result = combineResidentialLevers({
      state: STATE,
      housingSurfaces: undefined,
      parameters: { changementSystemeChauffage: CHANGEMENT },
    })._unsafeUnwrap()
    expect(result.reduction).toBe('346.91')
  })

  it('applique la sobriété seule : 624,17 × 10 % = 62,42 tCO2e', () => {
    const result = combineResidentialLevers({
      state: STATE,
      housingSurfaces: undefined,
      parameters: { sobriete: SOBRIETE },
    })._unsafeUnwrap()
    expect(result.reduction).toBe('62.42')
  })

  it('renvoie une réduction nulle sans levier', () => {
    expect(
      combineResidentialLevers({ state: STATE, housingSurfaces: undefined, parameters: {} })._unsafeUnwrap(),
    ).toEqual({ baselineEmissions: '624.17', reduction: '0', steps: [] })
  })

  it('ignore la rénovation sans surfaces de logements', () => {
    const result = combineResidentialLevers({
      state: STATE,
      housingSurfaces: undefined,
      parameters: { renovation: RENOVATION },
    })._unsafeUnwrap()
    expect(result.steps).toEqual([])
  })

  it('partage le reste quand une part cible manque : une seule part non précisée prend tout le reste', () => {
    const result = combineResidentialLevers({
      state: STATE,
      housingSurfaces: undefined,
      parameters: {
        changementSystemeChauffage: { ...CHANGEMENT, targetHeatNetworkShareFraction: undefined },
      },
    })._unsafeUnwrap()
    expect(result.reduction).toBe('346.91')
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
      state: empty,
      housingSurfaces: undefined,
      parameters: { changementSystemeChauffage: { targetElectricityShareFraction: quantity<'Fraction'>('0.3') } },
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
      state: gasOnly,
      housingSurfaces: undefined,
      parameters: { changementSystemeChauffage: { targetNaturalGasShareFraction: quantity<'Fraction'>('0.3') } },
    })._unsafeUnwrapErr()
    expect(error).toMatchObject({ kind: 'invalid_request', issues: [{ code: 'invalid_combination' }] })
  })
})
