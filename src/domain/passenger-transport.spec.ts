import { describe, expect, it } from 'vitest'
import { toBig } from './big-number.ts'
import {
  calculateEmissionFactorRatio,
  calculateCommuteGrowthFactor,
  calculatePassengerEmissions,
  calculatePassengerEmissionsReduction,
  createPassengerState,
  evolvePassengerState,
  scalePassengerTransport,
  type PassengerState,
} from './passenger-transport.ts'
import { quantity } from './units.ts'

const FLOWS = {
  carWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>('1000000'),
  publicTransportWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>('500000'),
  carEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.14'),
  busEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.8'),
}

const STATE: PassengerState = createPassengerState({
  flows: FLOWS,
  railShare: quantity<'Fraction'>('0.25'),
  railEmissionFactor: quantity<'KgCo2ePerPassengerKilometre'>('0.02'),
})

describe('createPassengerState', () => {
  it('reprend les flux, la part ferroviaire et le facteur ferroviaire', () => {
    expect([
      STATE.carWeeklyPassengerKm.toFixed(),
      STATE.publicTransportWeeklyPassengerKm.toFixed(),
      STATE.railShare.toFixed(),
      STATE.railEmissionFactor.toFixed(),
    ]).toEqual(['1000000', '500000', '0.25', '0.02'])
  })

  it('convertit les facteurs par véhicule.km en facteurs par passager.km : 0,14 ÷ 1,4 = 0,1 pour la voiture et 0,8 ÷ 10 = 0,08 pour le bus', () => {
    expect([STATE.carEmissionFactor.toFixed(), STATE.busEmissionFactor.toFixed()]).toEqual(['0.1', '0.08'])
  })

  it('suppose sans détail du parc un parc entièrement thermique au facteur moyen', () => {
    expect([
      STATE.carThermalEmissionFactor.toFixed(),
      STATE.busThermalEmissionFactor.toFixed(),
      STATE.carThermalFleetShare.toFixed(),
      STATE.busThermalFleetShare.toFixed(),
    ]).toEqual(['0.1', '0.08', '1', '1'])
  })

  it('donne aux véhicules électriques leur facteur par passager.km : 0,06403 ÷ 10 = 0,006403 pour le bus', () => {
    expect(STATE.busElectricEmissionFactor.toFixed()).toBe('0.006403')
  })

  it('suppose sans facteur ferroviaire un facteur nul', () => {
    const withoutRail = createPassengerState({ flows: FLOWS, railShare: STATE.railShare })
    expect(withoutRail.railEmissionFactor.toFixed()).toBe('0')
  })

  it('prend le détail du parc quand il est donné', () => {
    const detailed = createPassengerState({
      flows: FLOWS,
      railShare: STATE.railShare,
      thermalFleet: {
        carThermalEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.15'),
        busThermalEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.85'),
        carThermalFleetShare: quantity<'Fraction'>('0.9'),
        busThermalFleetShare: quantity<'Fraction'>('0.8'),
      },
    })
    expect([
      detailed.busThermalEmissionFactor.toFixed(),
      detailed.busThermalFleetShare.toFixed(),
    ]).toEqual(['0.085', '0.8'])
  })
})

describe('calculatePassengerEmissions', () => {
  it('donne 6 908,55 tCO2e : (1 000 000 × 0,14 ÷ 1,4 + 500 000 × 0,065) × 52,14 ÷ 1 000', () => {
    expect(calculatePassengerEmissions(STATE).toFixed()).toBe('6908.55')
  })

  it('compte tout le transport collectif au facteur ferroviaire si la part est 1 : (100 000 + 500 000 × 0,02) × 52,14 ÷ 1 000 = 5 735,4', () => {
    const allRail = { ...STATE, railShare: quantity<'Fraction'>('1') }
    expect(calculatePassengerEmissions(allRail).toFixed()).toBe('5735.4')
  })
})

describe('calculatePassengerEmissionsReduction', () => {
  it('donne la différence des émissions : 6 908,55 − 6 217,695 = 690,855', () => {
    const after: PassengerState = {
      ...STATE,
      carWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>(
        STATE.carWeeklyPassengerKm.times(toBig('0.9')).toFixed(),
      ),
      publicTransportWeeklyPassengerKm: quantity<'PassengerKilometresPerWeek'>(
        STATE.publicTransportWeeklyPassengerKm.times(toBig('0.9')).toFixed(),
      ),
    }
    expect(calculatePassengerEmissionsReduction({ before: STATE, after }).toFixed()).toBe('690.855')
  })

  it('est nulle entre deux états identiques', () => {
    expect(calculatePassengerEmissionsReduction({ before: STATE, after: STATE }).toFixed()).toBe('0')
  })
})

describe('scalePassengerTransport', () => {
  it('multiplie les passagers.km de la voiture et du transport collectif : ×1,05 donne 1 050 000 et 525 000', () => {
    const scaled = scalePassengerTransport({ state: STATE, factor: toBig('1.05') })
    expect([scaled.carWeeklyPassengerKm.toFixed(), scaled.publicTransportWeeklyPassengerKm.toFixed()]).toEqual([
      '1050000',
      '525000',
    ])
  })

  it('multiplie les émissions par le même facteur : 6 908,55 deviennent 7 253,9775 à ×1,05', () => {
    const scaled = scalePassengerTransport({ state: STATE, factor: toBig('1.05') })
    expect(calculatePassengerEmissions(scaled).toFixed()).toBe('7253.9775')
  })

  it('garde les facteurs d’émission, le parc et la part ferroviaire', () => {
    const scaled = scalePassengerTransport({ state: STATE, factor: toBig('0.9') })
    expect({
      ...scaled,
      carWeeklyPassengerKm: STATE.carWeeklyPassengerKm,
      publicTransportWeeklyPassengerKm: STATE.publicTransportWeeklyPassengerKm,
    }).toEqual(STATE)
  })
})


describe('calculateCommuteGrowthFactor', () => {
  it('additionne population et emploi pour les résidents sur place, comme le tableur : 0,4 × (1 + 0,1 + 0,2) + 0,4 × 1,1 + 0,2 × 1,2 = 1,2', () => {
    const factor = calculateCommuteGrowthFactor({
      populationFactor: toBig('1.1'),
      employmentFactor: toBig('1.2'),
      shares: {
        residentsWorkingLocally: toBig('0.4'),
        residentsWorkingElsewhere: toBig('0.4'),
        nonResidentWorkers: toBig('0.2'),
      },
    })
    expect(factor.toFixed()).toBe('1.2')
  })
})

describe('evolvePassengerState', () => {
  const MIXED_FLEET_STATE = createPassengerState({
    flows: {
      ...FLOWS,
      busEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.518'),
    },
    railShare: quantity<'Fraction'>('0'),
    thermalFleet: {
      carThermalEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.14'),
      busThermalEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.8'),
      carThermalFleetShare: quantity<'Fraction'>('1'),
      busThermalFleetShare: quantity<'Fraction'>('0.6'),
    },
  })
  const EVOLUTION = {
    carThermalConsumptionReduction: toBig('0'),
    carElectricConsumptionReduction: toBig('0'),
    busThermalConsumptionReduction: toBig('0.1'),
    busElectricConsumptionReduction: toBig('0.1'),
    busGasConsumptionReduction: toBig('0.1'),
    carBiofuelReduction: toBig('0.2'),
    busBiofuelReduction: toBig('0.2'),
    electricityFactorReduction: toBig('0.5'),
  }

  it('applique la consommation, puis le mix électrique à la part électrique et les biocarburants à la part thermique : le bus passe de 0,0518 à 0,03682746 par passager.km', () => {
    const { busEmissionFactor } = evolvePassengerState({ state: MIXED_FLEET_STATE, evolution: EVOLUTION })
    expect(busEmissionFactor.toFixed()).toBe('0.03682746')
  })

  it('garde le facteur moyen égal à la moyenne pondérée des facteurs thermique et électrique : 0,6 × 0,0576 + 0,4 × 0,00288135', () => {
    const evolved = evolvePassengerState({ state: MIXED_FLEET_STATE, evolution: EVOLUTION })
    expect([evolved.busThermalEmissionFactor.toFixed(), evolved.busElectricEmissionFactor.toFixed()]).toEqual([
      '0.0576',
      '0.00288135',
    ])
  })

  it('distingue les baisses de consommation thermique et électrique : 10 % et 30 % donnent 0,046095209607 par passager.km', () => {
    const evolved = evolvePassengerState({
      state: MIXED_FLEET_STATE,
      evolution: {
        ...EVOLUTION,
        busThermalConsumptionReduction: toBig('0.1'),
        busElectricConsumptionReduction: toBig('0.3'),
        busBiofuelReduction: toBig('0'),
        electricityFactorReduction: toBig('0'),
      },
    })
    expect(evolved.busEmissionFactor.decimalPlaces(12).toFixed()).toBe('0.046095209607')
  })

  it('garde un facteur moyen nul à zéro quand les facteurs thermique et électrique sont nuls', () => {
    const zero = quantity<'KgCo2ePerPassengerKilometre'>('0')
    const evolved = evolvePassengerState({
      state: {
        ...MIXED_FLEET_STATE,
        busEmissionFactor: zero,
        busThermalEmissionFactor: zero,
        busElectricEmissionFactor: zero,
      },
      evolution: EVOLUTION,
    })
    expect(evolved.busEmissionFactor.toFixed()).toBe('0')
  })

  it('laisse la voiture intacte quand sa consommation ne baisse pas et que son parc est thermique sans biocarburants', () => {
    const evolved = evolvePassengerState({
      state: MIXED_FLEET_STATE,
      evolution: { ...EVOLUTION, carBiofuelReduction: toBig('0'), busBiofuelReduction: toBig('0') },
    })
    expect(evolved.carEmissionFactor.toFixed()).toBe(MIXED_FLEET_STATE.carEmissionFactor.toFixed())
  })
})

describe('calculateEmissionFactorRatio', () => {
  it('rapporte le facteur après évolution au facteur actuel : 0,072 ÷ 0,1 = 0,72', () => {
    expect(calculateEmissionFactorRatio({ before: toBig('0.1'), after: toBig('0.072') }).toFixed()).toBe('0.72')
  })

  it('vaut 1 quand le facteur actuel est nul', () => {
    expect(calculateEmissionFactorRatio({ before: toBig('0'), after: toBig('0') }).toFixed()).toBe('1')
  })
})

describe('evolvePassengerState, bus au gaz', () => {
  const GAS_HALF_STATE = createPassengerState({
    flows: FLOWS,
    railShare: quantity<'Fraction'>('0'),
    thermalFleet: {
      carThermalEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.14'),
      busThermalEmissionFactor: quantity<'KgCo2ePerVehicleKilometre'>('0.8'),
      carThermalFleetShare: quantity<'Fraction'>('1'),
      busThermalFleetShare: quantity<'Fraction'>('1'),
    },
    busThermalGasShare: quantity<'Fraction'>('0.5'),
  })
  const EVOLUTION = {
    carThermalConsumptionReduction: toBig('0'),
    carElectricConsumptionReduction: toBig('0'),
    busThermalConsumptionReduction: toBig('0.1'),
    busElectricConsumptionReduction: toBig('0'),
    busGasConsumptionReduction: toBig('0.5'),
    carBiofuelReduction: toBig('0'),
    busBiofuelReduction: toBig('0.2'),
    electricityFactorReduction: toBig('0'),
  }

  it('applique au gaz sa propre consommation et pas les biocarburants, comme le tableur : 0,5 × 0,9 × 0,8 + 0,5 × 0,5 = 0,61', () => {
    const evolved = evolvePassengerState({ state: GAS_HALF_STATE, evolution: EVOLUTION })
    expect([
      evolved.busThermalEmissionFactor.dividedBy(GAS_HALF_STATE.busThermalEmissionFactor).toFixed(),
      evolved.busEmissionFactor.dividedBy(GAS_HALF_STATE.busEmissionFactor).toFixed(),
    ]).toEqual(['0.61', '0.61'])
  })
})
