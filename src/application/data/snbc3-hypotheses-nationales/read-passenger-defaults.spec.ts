import { describe, expect, it } from 'vitest'
import { toBig } from '../../../domain/big-number.ts'
import type { DataRow } from '../../../domain/data-source.ts'
import { createTemporaryCsvDataSource } from '../../../testing/temporary-csv-data-source.ts'
import { readPassengerNationalDefaults } from './read-passenger-defaults.ts'

function row(series: string, year: string, value: string): DataRow {
  return { trajectory_id: `${series}:${year}`, series, year, value }
}

const dataSource = createTemporaryCsvDataSource({
  'snbc3-hypotheses-nationales/trajectories': {
    keyColumn: 'trajectory_id',
    rows: [
      row('vp_thermal_kwh_per_100km', '2023', '50'),
      row('vp_thermal_kwh_per_100km', '2030', '45'),
      row('vp_electric_kwh_per_100km', '2023', '20'),
      row('vp_electric_kwh_per_100km', '2030', '19'),
      row('biofuel_gasoline_share', '2023', '0.1'),
      row('biofuel_gasoline_share', '2030', '0.2'),
    ],
  },
  'snbc3-poids-lourds/trajectories': {
    keyColumn: 'trajectory_id',
    rows: [
      row('consumption_diesel', '2023', '30'),
      row('consumption_diesel', '2030', '27'),
      row('consumption_electric', '2023', '100'),
      row('consumption_electric', '2030', '90'),
      row('consumption_gas', '2023', '40'),
      row('consumption_gas', '2030', '30'),
      row('biofuel_incorporation_diesel', '2023', '0.1'),
      row('biofuel_incorporation_diesel', '2030', '0.14'),
    ],
  },
})

describe('readPassengerNationalDefaults', () => {
  const defaults = readPassengerNationalDefaults({ dataSource, year: toBig('2030') })._unsafeUnwrap()

  it('donne la baisse de consommation des voitures par motorisation : 45 ÷ 50 donne 0,1 et 19 ÷ 20 donne 0,05', () => {
    expect([defaults.carThermalConsumptionReduction.toFixed(), defaults.carElectricConsumptionReduction.toFixed()]).toEqual([
      '0.1',
      '0.05',
    ])
  })

  it('donne la baisse de consommation des bus au gaz avec les poids lourds au gaz : 1 − 30 ÷ 40 = 0,25', () => {
    expect(defaults.busGasConsumptionReduction.toFixed()).toBe('0.25')
  })

  it('donne la baisse de consommation des bus avec les poids lourds : 27 ÷ 30 et 90 ÷ 100 donnent 0,1', () => {
    expect([defaults.busThermalConsumptionReduction.toFixed(), defaults.busElectricConsumptionReduction.toFixed()]).toEqual([
      '0.1',
      '0.1',
    ])
  })

  it('donne la hausse de biocarburant du bus par celle du diesel : 0,14 − 0,1 = 0,04', () => {
    expect(defaults.busBiofuelReduction.toFixed()).toBe('0.04')
  })

  it('donne celle de la voiture par la moyenne de l’essence, 0,2 − 0,1, et du diesel, 0,04 : 0,07', () => {
    expect(defaults.carBiofuelReduction.toFixed()).toBe('0.07')
  })

  it('refuse une année hors des séries', () => {
    expect(readPassengerNationalDefaults({ dataSource, year: toBig('2050') })._unsafeUnwrapErr()).toMatchObject({
      kind: 'invalid_dataset',
    })
  })
})
