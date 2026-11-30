import { describe, expect, it } from 'vitest'
import { transportMarchandisesReportModalRequestSchema } from './transport-marchandises-report-modal-request.ts'

function parametersOf(parameters: unknown) {
  return transportMarchandisesReportModalRequestSchema.safeParse({
    id: 'transport_marchandises_report_modal',
    territory: { level: 'region', code: '84' },
    parameters,
  })
}

function issuesOf(parameters: unknown): readonly string[] {
  const result = parametersOf(parameters)
  if (result.success) return []
  return result.error.issues.map(({ path }) => path.join('.'))
}

describe('transportMarchandisesReportModalRequestSchema', () => {
  it('accepte deux reports sans cyclologistique', () => {
    expect(parametersOf({ fractionRouteVersFerroviaire: '0.1', fractionRouteVersFluvial: '0.05' }).success).toBe(true)
  })

  it('accepte des t.km de cyclologistique', () => {
    expect(
      parametersOf({
        fractionRouteVersFerroviaire: '0.1',
        fractionRouteVersFluvial: '0.05',
        tonnesKilometresCyclologistique: '1000000',
      }).success,
    ).toBe(true)
  })

  it('accepte un report total de 100 % exactement', () => {
    expect(parametersOf({ fractionRouteVersFerroviaire: '0.6', fractionRouteVersFluvial: '0.4' }).success).toBe(true)
  })

  it('refuse un report total de plus de 100 %', () => {
    expect(issuesOf({ fractionRouteVersFerroviaire: '0.7', fractionRouteVersFluvial: '0.4' })).toEqual([
      'parameters.fractionRouteVersFluvial',
    ])
  })

  it.each([
    ['des t.km négatives', { fractionRouteVersFerroviaire: '0', fractionRouteVersFluvial: '0', tonnesKilometresCyclologistique: '-1' }, 'tonnesKilometresCyclologistique'],
    ['un texte pour les t.km', { fractionRouteVersFerroviaire: '0', fractionRouteVersFluvial: '0', tonnesKilometresCyclologistique: 'abc' }, 'tonnesKilometresCyclologistique'],
    ['une fraction hors de 0 à 1', { fractionRouteVersFerroviaire: '1.5', fractionRouteVersFluvial: '0' }, 'fractionRouteVersFerroviaire'],
    ['une fraction textuelle', { fractionRouteVersFerroviaire: 'abc', fractionRouteVersFluvial: '0' }, 'fractionRouteVersFerroviaire'],
  ])('refuse %s sans lever d’exception', (_label, parameters, field) => {
    expect(issuesOf(parameters)).toEqual([`parameters.${field}`])
  })

  it('refuse un report manquant et un paramètre en trop', () => {
    expect(issuesOf({ fractionRouteVersFerroviaire: '0.1' }).length).toBeGreaterThan(0)
    expect(issuesOf({ fractionRouteVersFerroviaire: '0', fractionRouteVersFluvial: '0', extra: '1' }).length).toBeGreaterThan(0)
  })
})
