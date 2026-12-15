import { describe, expect, it } from 'vitest'
import { buildOrecInventory } from './build-orec-inventory.ts'

const HEADER =
  'code_region;nom_epci;code_epci;annee_ref;id_indicateur;valeur;unite;confidentiel;statut;millesime;nom_observatoire;producteur;completude'

function line({
  code = '200041630',
  year = '2022',
  indicator,
  value,
  confidential = '0',
  status = 'consolidée',
  observatory = 'Observatoire Climat Air Energie Grand Est',
}: {
  code?: string
  year?: string
  indicator: string
  value: string
  confidential?: string
  status?: string
  observatory?: string
}): string {
  return `44;Ardenne Métropole;${code};${year};${indicator};${value};kteq CO2;${confidential};${status};2026-08;${observatory};"Atmo; Grand Est";0`
}

function source(lines: readonly string[]): string {
  return `﻿${[HEADER, ...lines].join('\r\n')}\r\n`
}

const RESIDENTIAL = { indicators: ['0101.0101'] }

const TRANSPORT = { indicators: ['0101.0105', '0101.0106'] }

describe('buildOrecInventory', () => {
  it('écrit pour chaque EPCI la dernière année publiée, en tCO2e', () => {
    const csv = source([
      line({ indicator: '0101.0101', value: '176,9654225', year: '2021' }),
      line({ indicator: '0101.0101', value: '150,5', year: '2023' }),
    ])
    expect(buildOrecInventory({ sourceCsv: csv, ...RESIDENTIAL })._unsafeUnwrap().csv).toBe(
      'code_epci,emissions_tco2e,annee,statut,observatoire\n200041630,150500,2023,consolidée,Observatoire Climat Air Energie Grand Est\n',
    )
  })

  it('additionne les indicateurs d’un secteur la même année : transport routier et autres transports', () => {
    const csv = source([
      line({ indicator: '0101.0105', value: '100' }),
      line({ indicator: '0101.0106', value: '8,5' }),
    ])
    expect(buildOrecInventory({ sourceCsv: csv, ...TRANSPORT })._unsafeUnwrap().csv).toContain('200041630,108500,2022,')
  })

  it('écarte une année où un indicateur du secteur manque', () => {
    const csv = source([
      line({ indicator: '0101.0105', value: '100', year: '2023' }),
      line({ indicator: '0101.0105', value: '90' }),
      line({ indicator: '0101.0106', value: '10' }),
    ])
    expect(buildOrecInventory({ sourceCsv: csv, ...TRANSPORT })._unsafeUnwrap().csv).toContain('200041630,100000,2022,')
  })

  it('écarte une valeur confidentielle ou vide', () => {
    const csv = source([
      line({ indicator: '0101.0101', value: '', confidential: '1', year: '2023' }),
      line({ indicator: '0101.0101', value: '', year: '2024' }),
      line({ indicator: '0101.0101', value: '5' }),
    ])
    expect(buildOrecInventory({ sourceCsv: csv, ...RESIDENTIAL })._unsafeUnwrap().csv).toContain('200041630,5000,2022,')
  })

  it('omet un EPCI sans aucune année complète', () => {
    const csv = source([
      line({ indicator: '0101.0101', value: '5' }),
      line({ code: '200000172', indicator: '0101.0105', value: '1' }),
    ])
    expect(buildOrecInventory({ sourceCsv: csv, ...TRANSPORT })._unsafeUnwrapErr()).toMatchObject({ reason: 'empty_dataset' })
    expect(buildOrecInventory({ sourceCsv: csv, ...RESIDENTIAL })._unsafeUnwrap().rowCount).toBe(1)
  })

  it('écarte les codes qui ne sont pas des EPCI, comme le reliquat ZZZZZZZZZ', () => {
    const csv = source([
      line({ indicator: '0101.0101', value: '5' }),
      line({ code: 'ZZZZZZZZZ', indicator: '0101.0101', value: '7' }),
    ])
    expect(buildOrecInventory({ sourceCsv: csv, ...RESIDENTIAL })._unsafeUnwrap().rowCount).toBe(1)
  })

  it('garde le statut provisoire publié', () => {
    const csv = source([line({ indicator: '0101.0101', value: '5', status: 'provisoire' })])
    expect(buildOrecInventory({ sourceCsv: csv, ...RESIDENTIAL })._unsafeUnwrap().csv).toContain(',provisoire,')
  })

  it('totalise les émissions', () => {
    const csv = source([
      line({ indicator: '0101.0101', value: '5' }),
      line({ code: '200000172', indicator: '0101.0101', value: '2,5' }),
    ])
    expect(buildOrecInventory({ sourceCsv: csv, ...RESIDENTIAL })._unsafeUnwrap().totals).toEqual({ emissions_tco2e: '7500' })
  })

  it('lit une valeur en notation scientifique : 2,5E-03 kteq valent 2,5 tCO2e', () => {
    const csv = source([line({ indicator: '0101.0101', value: '2,5E-03' })])
    expect(buildOrecInventory({ sourceCsv: csv, ...RESIDENTIAL })._unsafeUnwrap().csv).toContain('200041630,2.5,2022,')
  })

  it('refuse une valeur qui n’est pas un nombre', () => {
    const csv = source([line({ indicator: '0101.0101', value: 'abc' })])
    expect(buildOrecInventory({ sourceCsv: csv, ...RESIDENTIAL })._unsafeUnwrapErr()).toMatchObject({ reason: 'unreadable' })
  })

  it('refuse une unité autre que le kteq CO2', () => {
    const csv = source([line({ indicator: '0101.0101', value: '5' }).replace('kteq CO2', 'teq CO2')])
    expect(buildOrecInventory({ sourceCsv: csv, ...RESIDENTIAL })._unsafeUnwrapErr()).toMatchObject({
      reason: 'unreadable',
      detail: 'unité teq CO2 inattendue',
    })
  })

  it('refuse une source dont il manque une colonne', () => {
    const csv = source([line({ indicator: '0101.0101', value: '5' })]).replace('statut', 'etat')
    expect(buildOrecInventory({ sourceCsv: csv, ...RESIDENTIAL })._unsafeUnwrapErr()).toMatchObject({ reason: 'columns_mismatch' })
  })

  it('refuse un CSV illisible', () => {
    expect(buildOrecInventory({ sourceCsv: `${HEADER}\n"44`, ...RESIDENTIAL })._unsafeUnwrapErr()).toMatchObject({
      reason: 'malformed_csv',
    })
  })
})
