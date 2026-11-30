import type { FreightState } from '../domain/freight-transport.ts'
import { quantity } from '../domain/units.ts'

function freightStateOf({
  tonneKilometres = '1000000',
  thermal = '0.08',
  electric = thermal,
  zeroEmissionShare = '0',
}: {
  tonneKilometres?: string
  thermal?: string
  electric?: string
  zeroEmissionShare?: string
}): FreightState {
  return {
    roadTonneKilometres: quantity<'TonneKilometres'>(tonneKilometres),
    railTonneKilometres: quantity<'TonneKilometres'>('0'),
    waterwayTonneKilometres: quantity<'TonneKilometres'>('0'),
    thermalEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>(thermal),
    electricEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>(electric),
    zeroEmissionShare: quantity<'Fraction'>(zeroEmissionShare),
    railEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.006442462'),
    waterwayEmissionFactor: quantity<'KgCo2ePerTonneKilometre'>('0.0206283'),
  }
}

export { freightStateOf }
