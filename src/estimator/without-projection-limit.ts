import type { LeverLimit } from '../domain/lever-limits.ts'

// Source : documentation fonctionnelle PlanET (juin 2026), 10.6 : « estimation sur la base des données de territoires à date, sans projection dans le temps et impact des autres paramètres »
const WITHOUT_PROJECTION_LIMIT: LeverLimit = {
  limit: 'Estimation sur la base des données du territoire à date, sans projection dans le temps',
  effect:
    'Le résultat ne tient compte ni de l’évolution de la population ni des hypothèses nationales : ce n’est pas une estimation à l’horizon d’un plan d’actions',
}

export { WITHOUT_PROJECTION_LIMIT }
