import type BigNumber from 'bignumber.js'
import { sum, toBig } from '../../domain/big-number.ts'
import {
  HEATING_AND_HOT_WATER_SHARE,
  type ResidentialEnergyVector,
} from '../../domain/residential-heating-shares.ts'
import { withConsumption, type ResidentialState, type ResidentialVector } from '../../domain/residential-energy.ts'
import { quantity } from '../../domain/units.ts'
import type { Fraction, KgCo2ePerKwh, MegawattHours, SquareMetres } from '../../domain/units.ts'
import { HOUSING_TYPES, type HousingSurface, type HousingType } from '../../domain/housing-surface.ts'

// Source : documentation fonctionnelle PlanET (juin 2026), pp. 53-54 ; PlanET V1, Residentiel_Rénovation!B13 et A34 : une rénovation réduit de 35 % la consommation des maisons et des appartements construits avant 1971, exigence de l'ANAH
const RENOVATION_REDUCTION: Fraction = quantity<'Fraction'>('0.35')

// Source : documentation fonctionnelle PlanET (juin 2026), p. 54 : les logements collectifs construits après 1971 sont alignés sur les exigences BBC rénovation ; PlanET V1, Residentiel_Rénovation!B13 : moins de 110 kWhEP/m²/an
const BBC_PRIMARY_ENERGY_THRESHOLD: BigNumber = toBig('110')

// Source : PlanET V1, Residentiel_Rénovation!B13 : moins de 11 kgCO2eq/m²/an pour le BBC rénovation
const BBC_EMISSION_THRESHOLD: BigNumber = toBig('11')

// Source : arrêté du 13 août 2025 modifiant l'annexe 3 de l'arrêté du 31 mars 2021 relatif au DPE : coefficient de conversion de l'électricité en énergie primaire de 1,9 à compter du 1er janvier 2026 (2,3 avant), non donné par la documentation fonctionnelle ; non relu sur Légifrance, choix de conception, non validé
const ELECTRICITY_PRIMARY_ENERGY_FACTOR: BigNumber = toBig('1.9')

// Source : choix de conception, non validé : coefficient de conversion en énergie primaire des énergies autres que l'électricité (1), non donné par la documentation fonctionnelle
const OTHER_PRIMARY_ENERGY_FACTOR: BigNumber = toBig('1')

// Source : élément neutre de l'addition : aucune énergie évitée
const NO_AVOIDED_ENERGY: BigNumber = toBig('0')

// Source : BIPM, Le Système international d'unités (Brochure SI), préfixes SI : 1 MWh = 1 000 kWh
const KILOWATT_HOURS_PER_MEGAWATT_HOUR: BigNumber = toBig('1000')

// Source : src/domain/residential-consumption.ts : les cinq vecteurs de consommation résidentielle, sans le bois absent des données du territoire
const VECTORS: readonly ResidentialEnergyVector[] = [
  'electricity',
  'naturalGas',
  'fuelOil',
  'liquefiedPetroleumGas',
  'heat',
]

function primaryEnergyFactorOf(vector: ResidentialEnergyVector): BigNumber {
  return vector === 'electricity' ? ELECTRICITY_PRIMARY_ENERGY_FACTOR : OTHER_PRIMARY_ENERGY_FACTOR
}

function bbcIntensityCap({
  vector,
  emissionFactor,
}: {
  vector: ResidentialEnergyVector
  emissionFactor: KgCo2ePerKwh
}): BigNumber {
  const primaryEnergyCap = BBC_PRIMARY_ENERGY_THRESHOLD.dividedBy(primaryEnergyFactorOf(vector))
  if (emissionFactor.isZero()) return primaryEnergyCap
  const emissionCap = BBC_EMISSION_THRESHOLD.dividedBy(emissionFactor)
  return primaryEnergyCap.isLessThan(emissionCap) ? primaryEnergyCap : emissionCap
}

function calculateBbcAvoidedEnergy({
  vector,
  heatingAndHotWater,
  total,
  bbcShare,
  emissionFactor,
}: {
  vector: ResidentialEnergyVector
  heatingAndHotWater: BigNumber
  total: SquareMetres
  bbcShare: Fraction
  emissionFactor: KgCo2ePerKwh
}): BigNumber {
  if (total.isZero()) return NO_AVOIDED_ENERGY
  const energyInKwh = heatingAndHotWater.times(KILOWATT_HOURS_PER_MEGAWATT_HOUR)
  const intensity = energyInKwh.dividedBy(total)
  const cap = bbcIntensityCap({ vector, emissionFactor })
  if (intensity.isLessThanOrEqualTo(cap)) return NO_AVOIDED_ENERGY
  const excessPerSquareMetre = intensity.minus(cap)
  const bbcSurface = total.times(bbcShare)
  const excessEnergyInKwh = excessPerSquareMetre.times(bbcSurface)
  return excessEnergyInKwh.dividedBy(KILOWATT_HOURS_PER_MEGAWATT_HOUR)
}

function calculateAvoidedEnergyOfType({
  vector,
  heatingAndHotWater,
  surface,
  type,
  emissionFactor,
}: {
  vector: ResidentialEnergyVector
  heatingAndHotWater: BigNumber
  surface: HousingSurface
  type: HousingType
  emissionFactor: KgCo2ePerKwh
}): BigNumber {
  const { standardShare, bbcShare } = surface.byType[type]
  const standardEnergy = heatingAndHotWater.times(standardShare)
  const standardAvoidedEnergy = standardEnergy.times(RENOVATION_REDUCTION)
  const bbcAvoidedEnergy = calculateBbcAvoidedEnergy({
    vector,
    heatingAndHotWater,
    total: surface.total,
    bbcShare,
    emissionFactor,
  })
  return standardAvoidedEnergy.plus(bbcAvoidedEnergy)
}

function applyResidentielRenovation({
  state,
  renovatedFractions,
  housingSurfaces,
}: {
  state: ResidentialState
  renovatedFractions: Readonly<Record<HousingType, Fraction>>
  housingSurfaces: Readonly<Record<ResidentialEnergyVector, HousingSurface>>
}): ResidentialState {
  const renovatedConsumption = Object.fromEntries(
    VECTORS.map((vector) => {
      const surface = housingSurfaces[vector]
      const heatingAndHotWater = state.consumption[vector].times(HEATING_AND_HOT_WATER_SHARE[vector])
      const renovatedAvoidedEnergyByType = HOUSING_TYPES.map((type) => {
        const avoidedEnergyOfType = calculateAvoidedEnergyOfType({
          vector,
          heatingAndHotWater,
          surface,
          type,
          emissionFactor: state.emissionFactors[vector],
        })
        return avoidedEnergyOfType.times(renovatedFractions[type])
      })
      const renovatedAvoidedEnergy = sum(renovatedAvoidedEnergyByType)
      const remainingEnergy = state.consumption[vector].minus(renovatedAvoidedEnergy)
      return [vector, quantity<'MegawattHours'>(remainingEnergy.toFixed())]
    }),
  ) as Record<ResidentialEnergyVector, MegawattHours>
  const consumption: Readonly<Record<ResidentialVector, MegawattHours>> = {
    ...state.consumption,
    ...renovatedConsumption,
  }
  return withConsumption({ state, consumption })
}

export { applyResidentielRenovation }
