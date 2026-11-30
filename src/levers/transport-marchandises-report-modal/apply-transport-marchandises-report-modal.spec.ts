import { describe, expect, it } from 'vitest'
import type { FreightState } from '../../domain/freight-transport.ts'
import { quantity } from '../../domain/units.ts'
import { applyTransportMarchandisesReportModal } from './apply-transport-marchandises-report-modal.ts'

const STATE: FreightState = {
  roadTonneKilometres: quantity<'TonneKilometres'>('1000000'),
  railTonneKilometres: quantity<'TonneKilometres'>('0'),
  waterwayTonneKilometres: quantity<'TonneKilometres'>('0'),
  thermalEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.08'),
  electricEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.0467'),
  zeroEmissionShare: quantity<'Fraction'>('0.25'),
  railEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.006442462'),
  waterwayEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.0206283'),
}

function tonneKilometresAfter({
  state = STATE,
  rail = '0',
  waterway = '0',
  cyclologistic = '0',
}: {
  state?: FreightState
  rail?: string
  waterway?: string
  cyclologistic?: string
}) {
  const after = applyTransportMarchandisesReportModal({
    state,
    roadToRail: quantity<'Fraction'>(rail),
    roadToWaterway: quantity<'Fraction'>(waterway),
    cyclologisticTonneKilometres: quantity<'TonneKilometres'>(cyclologistic),
  })
  return {
    road: after.roadTonneKilometres.toFixed(),
    rail: after.railTonneKilometres.toFixed(),
    waterway: after.waterwayTonneKilometres.toFixed(),
  }
}

describe('applyTransportMarchandisesReportModal', () => {
  it('déplace 10 % vers le ferroviaire et 5 % vers le fluvial : la route perd 121 520 t.km, le ferroviaire en gagne 101 640 et le fluvial 47 880', () => {
    expect(tonneKilometresAfter({ rail: '0.1', waterway: '0.05' })).toEqual({
      road: '878480',
      rail: '101640',
      waterway: '47880',
    })
  })

  it('compte la distance supplémentaire du ferroviaire : 1 000 000 t.km reportées donnent 1 016 400 t.km ferroviaires et 193 600 t.km restent sur la route', () => {
    expect(tonneKilometresAfter({ rail: '1' })).toEqual({
      road: '193600',
      rail: '1016400',
      waterway: '0',
    })
  })

  it('retire les t.km de cyclologistique de la base du report : 600 000 t.km reportées', () => {
    expect(tonneKilometresAfter({ rail: '1', cyclologistic: '400000' })).toEqual({
      road: '516160',
      rail: '609840',
      waterway: '0',
    })
  })

  it('ne change rien sans report', () => {
    expect(tonneKilometresAfter({})).toEqual({ road: '1000000', rail: '0', waterway: '0' })
  })

  it('part des t.km routières de l’état reçu, par exemple après une sobriété', () => {
    const afterSobriety = { ...STATE, roadTonneKilometres: quantity<'TonneKilometres'>('900000') }
    expect(tonneKilometresAfter({ state: afterSobriety, rail: '0.1' })).toEqual({
      road: '827424',
      rail: '91476',
      waterway: '0',
    })
  })

  it('ajoute aux t.km ferroviaires et fluviales déjà présentes', () => {
    const withRail = { ...STATE, railTonneKilometres: quantity<'TonneKilometres'>('1000') }
    expect(tonneKilometresAfter({ state: withRail, rail: '0.1' }).rail).toBe('102640')
  })

  it('garde les facteurs d’émission et la part du parc', () => {
    const after = applyTransportMarchandisesReportModal({
      state: STATE,
      roadToRail: quantity<'Fraction'>('0.1'),
      roadToWaterway: quantity<'Fraction'>('0'),
      cyclologisticTonneKilometres: quantity<'TonneKilometres'>('0'),
    })
    expect({
      ...after,
      roadTonneKilometres: STATE.roadTonneKilometres,
      railTonneKilometres: STATE.railTonneKilometres,
    }).toEqual(STATE)
  })
})
