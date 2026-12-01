import { quantity, type Fraction } from '../../domain/units.ts'

type HeatingVector = 'electricity' | 'naturalGas' | 'fuelOil' | 'wood' | 'heat'

// Source : documentation fonctionnelle PlanET (juin 2026), équation 8, p. 55 : un seul « rendement moyen du chauffage avec ce vecteur » ; Residentiel_ChgtSyst!B15, « un seul coefficient utilisé » ; valeurs du parc existant, ADEME, La rénovation performante par étapes, p. 156 ; chaleur : Residentiel_ChgtSyst
const HEATING_EFFICIENCY: Readonly<Record<HeatingVector, Fraction>> = {
  electricity: quantity<'Fraction'>('0.95'),
  naturalGas: quantity<'Fraction'>('0.75'),
  fuelOil: quantity<'Fraction'>('0.75'),
  wood: quantity<'Fraction'>('0.70'),
  heat: quantity<'Fraction'>('1'),
}

export { HEATING_EFFICIENCY }
export type { HeatingVector }
