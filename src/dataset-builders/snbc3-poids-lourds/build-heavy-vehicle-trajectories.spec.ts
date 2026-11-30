import { describe, expect, it } from 'vitest'
import { buildHeavyVehicleTrajectories } from './build-heavy-vehicle-trajectories.ts'

const YEARS = ['2023', '2030', '2035', '2040', '2045', '2050']

function sourceRows(overrides: Readonly<Record<string, string>> = {}): string {
  const values: Record<string, string> = {
    fleet_share_diesel: '0.75',
    fleet_share_gas: '0.05',
    fleet_share_electric: '0.2',
    fleet_share_hydrogen: '0',
    consumption_diesel: '30',
    consumption_gas: '27',
    consumption_electric: '100',
    consumption_hydrogen: '7',
    biofuel_incorporation_diesel: '0.1',
    ...overrides,
  }
  const lines = Object.entries(values).flatMap(([serie, valeur]) =>
    YEARS.map((year) => `${serie},${year},${valeur},unite,1`),
  )
  return ['serie,annee,valeur,unite,ligne_feuille_transports', ...lines].join('\n') + '\n'
}

describe('buildHeavyVehicleTrajectories', () => {
  it('écrit une ligne par série et par année, avec une clé série:année', () => {
    const build = buildHeavyVehicleTrajectories(sourceRows())._unsafeUnwrap()
    const lines = build.csv.trim().split('\n')
    expect([lines[0], lines[1], lines.length]).toEqual([
      'trajectory_id,series,year,value',
      'fleet_share_diesel:2023,fleet_share_diesel,2023,0.75',
      55,
    ])
  })

  it('compte 54 lignes : 9 séries sur 6 années', () => {
    expect(buildHeavyVehicleTrajectories(sourceRows())._unsafeUnwrap().rowCount).toBe(54)
  })

  it('refuse des parts du parc qui ne font pas 1 : 0,75 + 0,05 + 0,3 = 1,1', () => {
    expect(buildHeavyVehicleTrajectories(sourceRows({ fleet_share_electric: '0.3' }))._unsafeUnwrapErr()).toMatchObject({
      reason: 'control_total_mismatch',
    })
  })

  it('refuse une série absente', () => {
    const text = sourceRows().split('\n').filter((line) => !line.startsWith('consumption_gas')).join('\n')
    expect(buildHeavyVehicleTrajectories(text)._unsafeUnwrapErr()).toMatchObject({ reason: 'empty_dataset' })
  })

  it('refuse une série inconnue', () => {
    const text = `${sourceRows()}fleet_share_unknown,2023,0,part,1\n`
    expect(buildHeavyVehicleTrajectories(text)._unsafeUnwrapErr()).toMatchObject({ reason: 'unreadable' })
  })

  it('refuse une valeur qui n’est pas un nombre', () => {
    expect(buildHeavyVehicleTrajectories(sourceRows({ consumption_diesel: 'abc' }))._unsafeUnwrapErr()).toMatchObject({
      reason: 'unreadable',
    })
  })

  it('arrondit à 12 décimales, la précision du chargeur', () => {
    const build = buildHeavyVehicleTrajectories(sourceRows({ consumption_diesel: '30.1234567890123456' }))._unsafeUnwrap()
    expect(build.csv).toContain('consumption_diesel:2023,consumption_diesel,2023,30.123456789012\n')
  })
})
