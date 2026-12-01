import { describe, expect, it } from 'vitest'
import type { FreightState } from '../../domain/freight-transport.ts'
import { quantity } from '../../domain/units.ts'
import {
  applyTransportMarchandisesEfficacite,
  ECODRIVING_POTENTIAL,
} from './apply-transport-marchandises-efficacite.ts'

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

function factorsAfter({
  ecodriving = '0',
  loadFactorIncrease = '0',
}: {
  ecodriving?: string
  loadFactorIncrease?: string
}) {
  const after = applyTransportMarchandisesEfficacite({
    state: STATE,
    ecodrivingApplication: quantity<'Fraction'>(ecodriving),
    loadFactorIncrease: quantity<'RelativeChange'>(loadFactorIncrease),
  })
  return {
    thermal: after.thermalEmissionFactor.toFixed(),
    electric: after.electricEmissionFactor.toFixed(),
  }
}

describe('applyTransportMarchandisesEfficacite', () => {
  it('baisse de 15 % les deux facteurs à 100 % d’écoconduite : 0,08 devient 0,068 et 0,0467 devient 0,039695', () => {
    expect(factorsAfter({ ecodriving: '1' })).toEqual({ thermal: '0.068', electric: '0.039695' })
  })

  it('baisse de 7,5 % les deux facteurs à 50 % d’écoconduite : 0,074 et 0,0431975', () => {
    expect(factorsAfter({ ecodriving: '0.5' })).toEqual({ thermal: '0.074', electric: '0.0431975' })
  })

  it('baisse les deux facteurs d’un sixième quand le chargement augmente de 20 %', () => {
    const { thermal } = factorsAfter({ loadFactorIncrease: '0.2' })
    expect(thermal.startsWith('0.0666666666666')).toBe(true)
  })

  it('ne change rien sans écoconduite ni chargement en plus', () => {
    expect(factorsAfter({})).toEqual({ thermal: '0.08', electric: '0.0467' })
  })

  it('ne change que les facteurs du parc', () => {
    const after = applyTransportMarchandisesEfficacite({
      state: STATE,
      ecodrivingApplication: quantity<'Fraction'>('1'),
      loadFactorIncrease: quantity<'RelativeChange'>('0'),
    })
    expect({
      ...after,
      thermalEmissionFactor: STATE.thermalEmissionFactor,
      electricEmissionFactor: STATE.electricEmissionFactor,
    }).toEqual(STATE)
  })

  it('utilise un potentiel d’écoconduite de 15 %, celui de la documentation (7.3.9.4) et du tableur', () => {
    expect(ECODRIVING_POTENTIAL.toFixed()).toBe('0.15')
  })
})
