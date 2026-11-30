import type BigNumber from 'bignumber.js'
import { toBig } from '../../domain/big-number.ts'
import type { PassengerState } from '../../domain/passenger-transport.ts'
import {
  quantity,
  type Fraction,
  type KgCo2ePerPassengerKilometre,
  type RelativeChange,
} from '../../domain/units.ts'

type EfficiencyFractions = {
  readonly carEcodrivingApplication: Fraction
  readonly busEcodrivingApplication: Fraction
  readonly carPassengerIncrease: RelativeChange
  readonly busPassengerIncrease: RelativeChange
}

// Source : élément neutre de la multiplication
const ONE: BigNumber = toBig('1')

// Source : documentation fonctionnelle PlanET (juin 2026), 7.3.4.3, p. 61 : « le pourcentage de potentiel de baisse par écoconduite est identique pour les TC routiers et les VP. PlanET propose une valeur par défaut de 10 % » (enquête IPSOS pour la Fondation Vinci Autoroutes) ; remplace le « ~15% » de DonneesReference!D29, la documentation l'emportant sur le tableur ; valeur confirmée par l'équipe le 2026-11-19
const ECODRIVING_POTENTIAL: Fraction = quantity<'Fraction'>('0.1')

function calculateRemainingShare({
  ecodrivingApplication,
  passengerIncrease,
}: {
  ecodrivingApplication: Fraction
  passengerIncrease: RelativeChange
}): BigNumber {
  const increasedOccupancy = ONE.plus(passengerIncrease)
  const occupancyEffect = ONE.dividedBy(increasedOccupancy)
  const ecodrivingGain = ecodrivingApplication.times(ECODRIVING_POTENTIAL)
  const ecodrivingEffect = ONE.minus(ecodrivingGain)
  return occupancyEffect.times(ecodrivingEffect)
}

function scaleEmissionFactor({
  emissionFactor,
  remainingShare,
}: {
  emissionFactor: KgCo2ePerPassengerKilometre
  remainingShare: BigNumber
}): KgCo2ePerPassengerKilometre {
  return quantity<'KgCo2ePerPassengerKilometre'>(emissionFactor.times(remainingShare).toFixed())
}

function applyTransportPersonnesEfficacite({
  state,
  fractions,
}: {
  state: PassengerState
  fractions: EfficiencyFractions
}): PassengerState {
  const carRemainingShare = calculateRemainingShare({
    ecodrivingApplication: fractions.carEcodrivingApplication,
    passengerIncrease: fractions.carPassengerIncrease,
  })
  const busRemainingShare = calculateRemainingShare({
    ecodrivingApplication: fractions.busEcodrivingApplication,
    passengerIncrease: fractions.busPassengerIncrease,
  })
  return {
    ...state,
    carEmissionFactor: scaleEmissionFactor({
      emissionFactor: state.carEmissionFactor,
      remainingShare: carRemainingShare,
    }),
    carThermalEmissionFactor: scaleEmissionFactor({
      emissionFactor: state.carThermalEmissionFactor,
      remainingShare: carRemainingShare,
    }),
    carElectricEmissionFactor: scaleEmissionFactor({
      emissionFactor: state.carElectricEmissionFactor,
      remainingShare: carRemainingShare,
    }),
    busEmissionFactor: scaleEmissionFactor({
      emissionFactor: state.busEmissionFactor,
      remainingShare: busRemainingShare,
    }),
    busThermalEmissionFactor: scaleEmissionFactor({
      emissionFactor: state.busThermalEmissionFactor,
      remainingShare: busRemainingShare,
    }),
    busElectricEmissionFactor: scaleEmissionFactor({
      emissionFactor: state.busElectricEmissionFactor,
      remainingShare: busRemainingShare,
    }),
  }
}

export { applyTransportPersonnesEfficacite, ECODRIVING_POTENTIAL }
export type { EfficiencyFractions }
