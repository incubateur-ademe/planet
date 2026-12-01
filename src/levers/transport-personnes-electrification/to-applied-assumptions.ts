import type { PassengerThermalFleet } from '../../domain/passenger-transport.ts'
import type { RailShare } from '../../application/data/transport-personnes/resolve-rail-share.ts'
import { toRailShareAssumption } from '../../application/data/transport-personnes/to-rail-share-assumption.ts'
import { FLEET_SOURCE } from '../../application/data/transport-personnes/fleet-source.ts'
import type { AppliedAssumptions } from '../../application/estimate/estimate-result.ts'
import type { Fraction } from '../../domain/units.ts'
import {
  ELECTRIC_BUS_EMISSION_FACTOR,
  ELECTRIC_CAR_EMISSION_FACTOR,
} from '../../domain/emission-factors.ts'
import {
  calculateElectrifiedBusShare,
  calculateElectrifiedCarShare,
  type ElectrificationFractions,
} from './apply-transport-personnes-electrification.ts'

function toElectricCarEmissionFactorAssumption(): AppliedAssumptions {
  return {
    electricCarEmissionFactor: {
      value: ELECTRIC_CAR_EMISSION_FACTOR.toFixed(),
      source:
        'Base Empreinte, élément 28007 (voiture électrique compacte), amont seul 0,013345 kgCO2e par véhicule.km, multiplié par la part « combustion à la centrale » de 67,4 % (documentation fonctionnelle, encadré électricité) ; aucune émission à l’échappement',
      limit:
        'Toute voiture électrifiée est comptée au même facteur, quel que soit le mix électrique du territoire',
    },
  }
}

function toElectricBusEmissionFactorAssumption(): AppliedAssumptions {
  return {
    electricBusEmissionFactor: {
      value: ELECTRIC_BUS_EMISSION_FACTOR.toFixed(),
      source:
        'Base Empreinte, 0,0095 kgCO2e par passager.km d’amont, multiplié par les 10 passagers du taux d’occupation et par la part « combustion à la centrale » de 67,4 % (documentation fonctionnelle, encadré électricité), en kgCO2e par véhicule.km ; aucune émission à l’échappement',
      limit:
        'Tout bus ou car électrifié est compté au même facteur, quel que soit le mix électrique du territoire',
    },
  }
}

function toCapLimit({ thermalShare, mode }: { thermalShare: Fraction; mode: string }): string {
  return thermalShare.isZero()
    ? `Le territoire n’a pas de ${mode} thermiques dans les données du parc, faute d’immatriculation ou parce que le parc est entièrement électrique : rien ne peut être électrifié`
    : `La part demandée dépasse la part de ${mode} thermiques du parc : seule la part thermique peut être électrifiée, la part demandée est plafonnée`
}

function toCarElectrificationCapAssumption({
  fractions,
  thermalFleet,
}: {
  fractions: ElectrificationFractions
  thermalFleet: PassengerThermalFleet
}): AppliedAssumptions {
  const electrifiedShare = calculateElectrifiedCarShare({ fractions, thermalFleet })
  if (electrifiedShare.isEqualTo(fractions.carElectrification)) return {}
  return {
    fractionElectrificationVoiture: {
      value: electrifiedShare.toFixed(),
      source: `${FLEET_SOURCE}, part des voitures roulant à l’essence, au diesel ou au gaz`,
      limit: toCapLimit({ thermalShare: thermalFleet.carThermalFleetShare, mode: 'voitures' }),
    },
  }
}

function toBusElectrificationCapAssumption({
  fractions,
  thermalFleet,
}: {
  fractions: ElectrificationFractions
  thermalFleet: PassengerThermalFleet
}): AppliedAssumptions {
  const electrifiedShare = calculateElectrifiedBusShare({ fractions, thermalFleet })
  if (electrifiedShare.isEqualTo(fractions.busElectrification)) return {}
  return {
    fractionElectrificationBus: {
      value: electrifiedShare.toFixed(),
      source: `${FLEET_SOURCE}, part des bus et cars roulant au diesel ou au gaz`,
      limit: toCapLimit({
        thermalShare: thermalFleet.busThermalFleetShare,
        mode: 'bus et cars',
      }),
    },
  }
}

function toElectrificationAssumptions({
  fractions,
  thermalFleet,
}: {
  fractions: ElectrificationFractions
  thermalFleet: PassengerThermalFleet
}): AppliedAssumptions {
  return {
    ...toElectricCarEmissionFactorAssumption(),
    ...toElectricBusEmissionFactorAssumption(),
    ...toCarElectrificationCapAssumption({ fractions, thermalFleet }),
    ...toBusElectrificationCapAssumption({ fractions, thermalFleet }),
  }
}

function toAppliedAssumptions({
  fractions,
  thermalFleet,
  railShare,
}: {
  fractions: ElectrificationFractions
  thermalFleet: PassengerThermalFleet
  railShare: RailShare
}): AppliedAssumptions {
  return {
    ...toElectrificationAssumptions({ fractions, thermalFleet }),
    ...toRailShareAssumption(railShare),
  }
}

export { toAppliedAssumptions, toElectrificationAssumptions }
