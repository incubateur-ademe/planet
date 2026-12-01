import type BigNumber from 'bignumber.js'
import { z } from 'zod'
import { parseBig, toBig } from '../domain/big-number.ts'

type DecarbonationPoint = {
  readonly year: BigNumber
  readonly share: BigNumber
}

// Source : documentation fonctionnelle PlanET (juin 2026), 8.1.6 : horizons de 2030 et 2050, 2031 et 2036 ; fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Transports : séries aux années 2030, 2035, 2040, 2045 et 2050
const DECARBONATION_YEARS: readonly string[] = ['2030', '2035', '2040', '2045', '2050']

// Source : choix de conception, non validé : exemple de décarbonation de l'électricité donné dans les messages d'erreur
const EXAMPLE = '{ "2030": 0.2, "2035": 0.35, "2040": 0.5, "2045": 0.65, "2050": 0.8 }'

// Source : choix de conception, non validé : messages d'erreur de la décarbonation saisie, selon le vecteur énergétique
function decarbonationMessages(energy: string) {
  return {
    unknownYear: `les années attendues sont ${DECARBONATION_YEARS.join(', ')}, par exemple ${EXAMPLE}`,
    invalidShare: `doit être une part de 0 à 1 de baisse du facteur d’émission ${energy}, par exemple 0.5 pour 50 %`,
    missingYears: (missing: readonly string[]) =>
      `renseignez toutes les années, il manque ${missing.join(', ')}, par exemple ${EXAMPLE}`,
  }
}

function isShare(input: unknown): input is string | number {
  return (
    (typeof input === 'string' || typeof input === 'number') &&
    parseBig(String(input)).match(
      (share) => share.isGreaterThanOrEqualTo(0) && share.isLessThanOrEqualTo(1),
      () => false,
    )
  )
}

function createDecarbonationSchema(energy: string) {
  const messages = decarbonationMessages(energy)
  return z
  .record(z.string(), z.unknown())
  .transform((input, context): readonly DecarbonationPoint[] => {
    const unknownYears = Object.keys(input).filter((year) => !DECARBONATION_YEARS.includes(year))
    const invalidShares = Object.values(input).filter((share) => !isShare(share))
    const missing = DECARBONATION_YEARS.filter((year) => !(year in input))
    const failure =
      unknownYears.length > 0
        ? { message: messages.unknownYear, code: 'out_of_range' }
        : invalidShares.length > 0
          ? { message: messages.invalidShare, code: 'out_of_range' }
          : missing.length > 0
            ? { message: messages.missingYears(missing), code: 'required' }
            : undefined
    if (failure !== undefined) {
      context.addIssue({ code: 'custom', message: failure.message, input, params: { code: failure.code } })
      return z.NEVER
    }
    return DECARBONATION_YEARS.map((year) => ({ year: toBig(year), share: toBig(String(input[year])) }))
  })
  .meta({
    description: `Baisse du facteur d’émission ${energy} par rapport à 2023, une part de 0 à 1 pour chaque année, par exemple ${EXAMPLE}`,
  })
}

const electricityDecarbonationSchema = createDecarbonationSchema('de l’électricité')

const gasDecarbonationSchema = createDecarbonationSchema('du gaz')

export { DECARBONATION_YEARS, electricityDecarbonationSchema, gasDecarbonationSchema }
export type { DecarbonationPoint }
