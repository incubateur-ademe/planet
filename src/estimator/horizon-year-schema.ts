import { z } from 'zod'
import { parseBig, toBig } from '../domain/big-number.ts'

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports : les consommations du parc sont données de 2023 à 2050
const FIRST_HORIZON_YEAR = 2023

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports : les consommations du parc sont données de 2023 à 2050
const LAST_HORIZON_YEAR = 2050

// Source : choix de conception, non validé : message d'erreur de l'année d'horizon
const HORIZON_YEAR_MESSAGE =
  'doit être une année entière de 2023 à 2050, par exemple 2030 pour la consommation des poids lourds en 2030'

const horizonYearSchema = z
  .union([z.number(), z.string()])
  .transform((input, context) => {
    const isHorizonYear = parseBig(String(input)).match(
      (year) =>
        year.isInteger() &&
        year.isGreaterThanOrEqualTo(FIRST_HORIZON_YEAR) &&
        year.isLessThanOrEqualTo(LAST_HORIZON_YEAR),
      () => false,
    )
    if (isHorizonYear) return toBig(String(input))
    context.addIssue({
      code: 'custom',
      message: HORIZON_YEAR_MESSAGE,
      input,
      params: { code: 'out_of_range' },
    })
    return z.NEVER
  })
  .meta({ description: 'Année de l’horizon de projection, de 2023 à 2050, par exemple 2030' })

export { horizonYearSchema }
