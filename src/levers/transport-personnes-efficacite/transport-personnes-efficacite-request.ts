import BigNumber from 'bignumber.js'
import { z } from 'zod'
import {
  fractionSchema,
  relativeChangeSchema,
  territorySchema,
} from '../../application/estimate/shared-schemas.ts'
import { toBig } from '../../domain/big-number.ts'
import type { ComputedLevels } from '../../domain/lever-registry.ts'
import { BUS_PASSENGERS_PER_VEHICLE, CAR_PASSENGERS_PER_VEHICLE } from '../../domain/vehicle-occupancy.ts'

// Source : choix de conception, non validé (décision du 2026-12-02) : une voiture compte au plus 5 places ; ni la documentation ni le tableur ne bornent l'augmentation du taux d'occupation
const CAR_SEATS: BigNumber = toBig('5')

// Source : choix de conception, non validé (décision du 2026-12-02) : un bus standard de 12 m compte environ 100 places, debout comprises ; ni la documentation ni le tableur ne bornent l'augmentation du taux d'occupation
const BUS_CAPACITY: BigNumber = toBig('100')

// Source : choix de conception, non validé : précision du maximum annoncé dans le message d'erreur, arrondi vers le bas pour rester acceptable
const MESSAGE_DECIMALS = 2

// Source : élément neutre de la multiplication, pour le facteur « 1 + augmentation » du taux d'occupation
const ONE: BigNumber = toBig('1')

function passengerIncreaseSchema({
  passengersPerVehicle,
  capacity,
  vehicle,
}: {
  passengersPerVehicle: BigNumber
  capacity: BigNumber
  vehicle: string
}) {
  const passengersRatio = capacity.dividedBy(passengersPerVehicle)
  const maximumIncrease = passengersRatio.minus(ONE)
  return relativeChangeSchema
    .refine((increase) => !increase.isNegative(), {
      message: 'doit être positif ou nul, par exemple 0.25 pour 25 % de passagers en plus par véhicule',
      params: { code: 'out_of_range' },
    })
    .refine(
      (increase) => {
        const factor = ONE.plus(increase)
        return passengersPerVehicle.times(factor).isLessThanOrEqualTo(capacity)
      },
      {
        message: `doit être au plus ${maximumIncrease.decimalPlaces(MESSAGE_DECIMALS, BigNumber.ROUND_DOWN).toFixed()} (${capacity.toFixed()} places par ${vehicle} pour ${passengersPerVehicle.toFixed()} passagers en moyenne), par exemple 0.25 pour 25 % de passagers en plus par véhicule ; une fraction, pas un pourcentage`,
        params: { code: 'out_of_range' },
      },
    )
}

const carPassengerIncreaseSchema = passengerIncreaseSchema({
  passengersPerVehicle: CAR_PASSENGERS_PER_VEHICLE,
  capacity: CAR_SEATS,
  vehicle: 'voiture',
})

const busPassengerIncreaseSchema = passengerIncreaseSchema({
  passengersPerVehicle: BUS_PASSENGERS_PER_VEHICLE,
  capacity: BUS_CAPACITY,
  vehicle: 'bus',
})

const transportPersonnesEfficaciteRequestSchema = z.strictObject({
  id: z.literal('transport_personnes_efficacite'),
  territory: territorySchema,
  parameters: z.strictObject({
    fractionApplicationEcoconduiteVoiture: fractionSchema,
    fractionApplicationEcoconduiteBus: fractionSchema,
    augmentationOccupationVoiture: carPassengerIncreaseSchema,
    augmentationOccupationBus: busPassengerIncreaseSchema,
    fractionFerroviaireTransportsCollectifs: fractionSchema.optional(),
  }),
})

type TransportPersonnesEfficaciteRequestInput = z.input<
  typeof transportPersonnesEfficaciteRequestSchema
>

type TransportPersonnesEfficaciteRequest = z.output<
  typeof transportPersonnesEfficaciteRequestSchema
> & {
  readonly territory: { readonly level: ComputedLevels<'transport_personnes_efficacite'> }
}

export { transportPersonnesEfficaciteRequestSchema }
export type { TransportPersonnesEfficaciteRequest, TransportPersonnesEfficaciteRequestInput }
