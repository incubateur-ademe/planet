import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createEstimationContext } from '../../application/estimate/create-estimation-context.ts'
import { createCsvDataSource } from '../../infrastructure/csv/csv-data-source.ts'
import { estimate } from './estimate.ts'
import {
  transportMarchandisesReportModalRequestSchema,
  type TransportMarchandisesReportModalRequest,
} from './transport-marchandises-report-modal-request.ts'

const context = createEstimationContext(
  createCsvDataSource(join(import.meta.dirname, '..', '..', '..', 'data')),
)

function toRequest({
  code,
  tonnesKilometresCyclologistique,
}: {
  code: string
  tonnesKilometresCyclologistique?: string
}): TransportMarchandisesReportModalRequest {
  const parsed = transportMarchandisesReportModalRequestSchema.parse({
    id: 'transport_marchandises_report_modal',
    territory: { level: 'region', code },
    parameters: {
      fractionRouteVersFerroviaire: '0.1',
      fractionRouteVersFluvial: '0.05',
      tonnesKilometresCyclologistique,
    },
  })
  return { ...parsed, territory: { ...parsed.territory, level: 'region' } }
}

describe('estimate transport_marchandises_report_modal, SDES 2024 et OMINEA 2024', () => {
  it.each([
    ['84', '409425.15'],
    ['53', '163364.33'],
    ['11', '284090.01'],
    ['94', '2802.81'],
    ['32', '396077.5'],
  ])('à 10 %% de ferroviaire et 5 %% de fluvial, la région %s évite %s tCO2e', (code, expected) => {
    expect(estimate(toRequest({ code }), context)._unsafeUnwrap().reduction.toFixed()).toBe(expected)
  })

  it.each([
    ['84', '398260.92'],
    ['53', '152164.67'],
    ['11', '272944.03'],
    ['94', '-8231.47'],
    ['32', '384827.77'],
  ])(
    'avec un milliard de t.km de cyclologistique, la région %s évite %s tCO2e',
    (code, expected) => {
      const request = toRequest({ code, tonnesKilometresCyclologistique: '1000000000' })
      expect(estimate(request, context)._unsafeUnwrap().reduction.toFixed()).toBe(expected)
    },
  )

  it('refuse l’outre-mer, absent des données', () => {
    expect(estimate(toRequest({ code: '01' }), context)._unsafeUnwrapErr()).toMatchObject({
      kind: 'missing_data',
    })
  })
})
