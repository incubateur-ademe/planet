import type { AppliedAssumptions } from '../../application/estimate/estimate-result.ts'
import { quantity, type Fraction } from '../../domain/units.ts'

// Source : documentation fonctionnelle PlanET (juin 2026), 7.2.4.2 : « PlanET propose une valeur par défaut compte tenu des retours d'expérience : 12 % (valeur moyenne observée par le projet Déclics entre 2008 et 2018) »
const DEFAULT_CONSUMPTION_REDUCTION: Fraction = quantity<'Fraction'>('0.12')

function resolveConsumptionReduction(requested: Fraction | undefined): Fraction {
  return requested ?? DEFAULT_CONSUMPTION_REDUCTION
}

function toConsumptionReductionAssumption(requested: Fraction | undefined): AppliedAssumptions {
  if (requested !== undefined) return {}
  return {
    consumptionReduction: {
      value: DEFAULT_CONSUMPTION_REDUCTION.toFixed(),
      source:
        'Documentation fonctionnelle PlanET (juin 2026), 7.2.4.2 : valeur par défaut de 12 %, moyenne observée par le projet Déclics entre 2008 et 2018',
      limit:
        'Une moyenne de retours d’expérience, pas une valeur du territoire ; la documentation précise qu’elle ne renvoie pas à la trajectoire SNBC',
    },
  }
}

export { resolveConsumptionReduction, toConsumptionReductionAssumption }
