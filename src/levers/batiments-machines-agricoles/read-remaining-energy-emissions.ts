import { Result } from 'neverthrow'
import type { EstimationContext } from '../../application/estimate/estimation-context.ts'
import { ensureLevelComputed } from '../../application/estimate/ensure-level-computed.ts'
import type { EstimationError } from '../../application/estimate/estimation-error.ts'
import { readHeatEmissionFactor } from '../../application/heat-networks/read-heat-emission-factor.ts'
import { reseauxChaleurNetworksDataset } from '../../application/heat-networks/read-heat-networks.ts'
import { quantity } from '../../domain/units.ts'
import type { Level, Territory } from '../../domain/territory.ts'
import type { BatimentsMachinesAgricolesRequest } from './batiments-machines-agricoles-request.ts'
import {
  calculateRemainingEnergyEmissions,
  type RemainingEnergyEmissions,
} from './calculate-remaining-energy-emissions.ts'
import { getAgriculturalConsumption } from './data/get-agricultural-consumption.ts'

type RequestedReductions = BatimentsMachinesAgricolesRequest['parameters']

// Source : choix de conception, non validé : sans le levier bâtiments et machines agricoles, aucune consommation n'est réduite
const NO_REDUCTION = quantity<'Fraction'>('0')

// Source : choix de conception, non validé : sans le levier bâtiments et machines agricoles, la consommation d'électricité n'est pas réduite
const NO_ELECTRICITY_REDUCTION = quantity<'ReductionFraction'>('0')

function readRemainingEnergyEmissions({
  territory,
  parameters,
  context,
}: {
  territory: Territory<Level>
  parameters: RequestedReductions | undefined
  context: EstimationContext
}): Result<RemainingEnergyEmissions, EstimationError> {
  const { dataSource, getCommunesOf, getRegionByCommune } = context
  return ensureLevelComputed({ lever: 'batiments_machines_agricoles', level: territory.level }).andThen((level) => {
    const located = { ...territory, level }
    return getCommunesOf(located).andThen((communes) =>
      Result.combine([
        getAgriculturalConsumption({ dataSource, territory: located, communes, getRegionByCommune }),
        readHeatEmissionFactor({ dataSource, dataset: reseauxChaleurNetworksDataset, communes }),
      ]).map(([consumption, heatEmissionFactor]) =>
        calculateRemainingEnergyEmissions({
          reductionFractions: {
            electricity: parameters?.fractionReductionElectricite ?? NO_ELECTRICITY_REDUCTION,
            naturalGas: parameters?.fractionReductionGazNaturel ?? NO_REDUCTION,
            heat: parameters?.fractionReductionChaleur ?? NO_REDUCTION,
          },
          consumption,
          heatEmissionFactor,
        }),
      ),
    )
  })
}

export { readRemainingEnergyEmissions }
