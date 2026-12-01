import type BigNumber from 'bignumber.js'
import { toBig } from '../../domain/big-number.ts'
import type { FreightState } from '../../domain/freight-transport.ts'
import {
  quantity,
  type Fraction,
  type KgCo2ePerTonneKilometre,
  type RelativeChange,
} from '../../domain/units.ts'

// Source : élément neutre de la multiplication
const ONE: BigNumber = toBig('1')

// Source : documentation fonctionnelle PlanET (juin 2026), 7.3.9.4, p. 66 : « Le potentiel de réduction d'émission dues à l'application de l'écoconduite est fixé à 15 % » ; DonneesReference!D29, « ~15% »
const ECODRIVING_POTENTIAL: Fraction = quantity<'Fraction'>('0.15')

function calculateReductionFraction({
  ecodrivingApplication,
  loadFactorIncrease,
}: {
  ecodrivingApplication: Fraction
  loadFactorIncrease: RelativeChange
}): BigNumber {
  const increasedLoadFactor = ONE.plus(loadFactorIncrease)
  const loadFactorEffect = ONE.dividedBy(increasedLoadFactor)
  const ecodrivingGain = ecodrivingApplication.times(ECODRIVING_POTENTIAL)
  const ecodrivingEffect = ONE.minus(ecodrivingGain)
  const remainingEmissions = loadFactorEffect.times(ecodrivingEffect)
  return ONE.minus(remainingEmissions)
}

function scaleEmissionFactor({
  emissionFactor,
  remainingShare,
}: {
  emissionFactor: KgCo2ePerTonneKilometre
  remainingShare: BigNumber
}): KgCo2ePerTonneKilometre {
  return quantity<'KgCo2ePerTonneKilometre'>(emissionFactor.times(remainingShare).toFixed())
}

function applyTransportMarchandisesEfficacite({
  state,
  ecodrivingApplication,
  loadFactorIncrease,
}: {
  state: FreightState
  ecodrivingApplication: Fraction
  loadFactorIncrease: RelativeChange
}): FreightState {
  const reductionFraction = calculateReductionFraction({ ecodrivingApplication, loadFactorIncrease })
  const remainingShare = ONE.minus(reductionFraction)
  return {
    ...state,
    thermalEmissionFactor: scaleEmissionFactor({
      emissionFactor: state.thermalEmissionFactor,
      remainingShare,
    }),
    electricEmissionFactor: scaleEmissionFactor({
      emissionFactor: state.electricEmissionFactor,
      remainingShare,
    }),
  }
}

export { applyTransportMarchandisesEfficacite, ECODRIVING_POTENTIAL }
