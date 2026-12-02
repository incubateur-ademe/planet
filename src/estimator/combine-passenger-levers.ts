import type BigNumber from 'bignumber.js'
import { sum } from '../domain/big-number.ts'
import {
  calculateEmissionFactorRatio,
  calculateCommuteGrowthFactor,
  calculatePassengerEmissions,
  calculatePassengerEmissionsReduction,
  evolvePassengerState,
  scalePassengerTransport,
  type PassengerEvolution,
  type PassengerState,
} from '../domain/passenger-transport.ts'
import { applyTransportPersonnesEfficacite } from '../levers/transport-personnes-efficacite/index.ts'
import { applyTransportPersonnesElectrification } from '../levers/transport-personnes-electrification/index.ts'
import { applyTransportPersonnesReportModal } from '../levers/transport-personnes-report-modal/index.ts'
import { applyTransportPersonnesSobrieteDeplacements } from '../levers/transport-personnes-sobriete-deplacements/index.ts'
import { toBig } from '../domain/big-number.ts'
import type { PassengerNationalDefaults } from '../application/data/snbc3-hypotheses-nationales/read-passenger-defaults.ts'
import { chainStages, toOutput, type Stage } from './chain-stages.ts'
import type { LeverCombination, ProjectionStep } from './combination.ts'
import { detailProjection } from './detail-projection.ts'
import { projectPopulation } from './project-population.ts'
import type { ScenarioPersonnesRequest } from './scenario-personnes-request.ts'

// Source : élément neutre de la multiplication, pour le facteur « 1 + évolution » de l'emploi
const ONE = toBig('1')

// Source : choix de conception, non validé : une évolution, une baisse de consommation ou de facteur non saisie vaut 0
const NO_EVOLUTION = toBig('0')

type PassengerStage = Stage<PassengerState>

type PassengerParameters = ScenarioPersonnesRequest['parameters']

type PassengerOutOfScope = {
  readonly cars: BigNumber
  readonly twoWheelers: BigNumber
  readonly buses: BigNumber
}

function sobrieteDeplacementsStages({ sobrieteDeplacements }: PassengerParameters): readonly PassengerStage[] {
  if (sobrieteDeplacements === undefined) return []
  return [
    {
      lever: 'transport_personnes_sobriete_deplacements',
      apply: (state) =>
        applyTransportPersonnesSobrieteDeplacements({
          state,
          distanceReduction: sobrieteDeplacements.fractionReductionDistanceDomicileTravail,
        }),
    },
  ]
}

function reportModalStages({ reportModal }: PassengerParameters): readonly PassengerStage[] {
  if (reportModal === undefined) return []
  return [
    {
      lever: 'transport_personnes_report_modal',
      apply: (state) =>
        applyTransportPersonnesReportModal({
          state,
          fractions: {
            carToPublicTransport: reportModal.fractionVoitureVersTransportsCollectifs,
            carToActiveModes: reportModal.fractionVoitureVersModesActifs,
            publicTransportToActiveModes: reportModal.fractionTransportsCollectifsVersModesActifs,
          },
        }),
    },
  ]
}

function efficaciteStages({ efficacite }: PassengerParameters): readonly PassengerStage[] {
  if (efficacite === undefined) return []
  return [
    {
      lever: 'transport_personnes_efficacite',
      apply: (state) =>
        applyTransportPersonnesEfficacite({
          state,
          fractions: {
            carEcodrivingApplication: efficacite.fractionApplicationEcoconduiteVoiture,
            busEcodrivingApplication: efficacite.fractionApplicationEcoconduiteBus,
            carPassengerIncrease: efficacite.augmentationOccupationVoiture,
            busPassengerIncrease: efficacite.augmentationOccupationBus,
          },
        }),
    },
  ]
}

function electrificationStages({ electrification }: PassengerParameters): readonly PassengerStage[] {
  if (electrification === undefined) return []
  return [
    {
      lever: 'transport_personnes_electrification',
      apply: (state) =>
        applyTransportPersonnesElectrification({
          state,
          fractions: {
            carElectrification: electrification.fractionElectrificationVoiture,
            busElectrification: electrification.fractionElectrificationBus,
          },
        }),
    },
  ]
}

function toStages(parameters: PassengerParameters): readonly PassengerStage[] {
  return [
    ...sobrieteDeplacementsStages(parameters),
    ...reportModalStages(parameters),
    ...efficaciteStages(parameters),
    ...electrificationStages(parameters),
  ]
}

function projectOutOfScope({
  state,
  parameters,
  evolution,
  outOfScope,
  twoWheelerBiofuelReduction,
}: {
  state: PassengerState
  parameters: PassengerParameters
  evolution: PassengerEvolution
  outOfScope: PassengerOutOfScope
  twoWheelerBiofuelReduction: BigNumber
}): BigNumber {
  const electrified = electrificationStages(parameters).reduce((current, stage) => stage.apply(current), state)
  const evolved = evolvePassengerState({ state: electrified, evolution })
  const carRatio = calculateEmissionFactorRatio({ before: state.carEmissionFactor, after: evolved.carEmissionFactor })
  const busRatio = calculateEmissionFactorRatio({ before: state.busEmissionFactor, after: evolved.busEmissionFactor })
  const twoWheelerRatio = ONE.minus(twoWheelerBiofuelReduction)
  return sum([
    outOfScope.cars.times(carRatio),
    outOfScope.twoWheelers.times(twoWheelerRatio),
    outOfScope.buses.times(busRatio),
  ])
}

function detailPassengerProjection({
  afterLevers,
  scaled,
  evolution,
  electricityEntered,
}: {
  afterLevers: PassengerState
  scaled: PassengerState
  evolution: PassengerEvolution
  electricityEntered: boolean
}): readonly ProjectionStep[] {
  const unchanged: PassengerEvolution = {
    carThermalConsumptionReduction: NO_EVOLUTION,
    carElectricConsumptionReduction: NO_EVOLUTION,
    busThermalConsumptionReduction: NO_EVOLUTION,
    busElectricConsumptionReduction: NO_EVOLUTION,
    busGasConsumptionReduction: NO_EVOLUTION,
    carBiofuelReduction: NO_EVOLUTION,
    busBiofuelReduction: NO_EVOLUTION,
    electricityFactorReduction: NO_EVOLUTION,
  }
  const withConsumption: PassengerEvolution = {
    ...unchanged,
    carThermalConsumptionReduction: evolution.carThermalConsumptionReduction,
    carElectricConsumptionReduction: evolution.carElectricConsumptionReduction,
    busThermalConsumptionReduction: evolution.busThermalConsumptionReduction,
    busElectricConsumptionReduction: evolution.busElectricConsumptionReduction,
    busGasConsumptionReduction: evolution.busGasConsumptionReduction,
  }
  const withElectricity = { ...withConsumption, electricityFactorReduction: evolution.electricityFactorReduction }
  const reach = (partial: PassengerEvolution): PassengerState => evolvePassengerState({ state: scaled, evolution: partial })
  return detailProjection({
    start: afterLevers,
    stages: [
      { evolution: 'population_employment', applied: true, reached: reach(unchanged) },
      { evolution: 'vehicle_consumption', applied: true, reached: reach(withConsumption) },
      { evolution: 'electricity_mix', applied: electricityEntered, reached: reach(withElectricity) },
      { evolution: 'biofuels', applied: true, reached: reach(evolution) },
    ],
    calculateReduction: calculatePassengerEmissionsReduction,
  })
}

function combinePassengerLevers({
  state,
  parameters,
  nationalDefaults,
  outOfScope,
}: {
  state: PassengerState
  parameters: PassengerParameters
  nationalDefaults: PassengerNationalDefaults
  outOfScope: PassengerOutOfScope | undefined
}): LeverCombination {
  const chain = chainStages({
    initial: state,
    stages: toStages(parameters),
    calculateReduction: calculatePassengerEmissionsReduction,
  })
  const totalReduction = calculatePassengerEmissionsReduction({ before: state, after: chain.final })
  const combination: LeverCombination = {
    baselineEmissions: toOutput(calculatePassengerEmissions(state)),
    reduction: toOutput(totalReduction),
    steps: chain.steps,
  }
  const { projection } = parameters
  if (projection === undefined) return combination
  const { anneeHorizon, decarbonationElectricite, evolutionEmplois, repartitionFluxDomicileTravail } = projection
  const employmentFactor = ONE.plus(evolutionEmplois ?? projection.evolutionPopulation)
  const shares =
    repartitionFluxDomicileTravail === undefined
      ? undefined
      : {
          residentsWorkingLocally: repartitionFluxDomicileTravail.residentsSurPlace,
          residentsWorkingElsewhere: repartitionFluxDomicileTravail.residentsHorsTerritoire,
          nonResidentWorkers: repartitionFluxDomicileTravail.frontaliers,
        }
  const evolution = {
    carThermalConsumptionReduction:
      projection.baisseConsommationVoiture ?? nationalDefaults.carThermalConsumptionReduction,
    carElectricConsumptionReduction:
      projection.baisseConsommationVoiture ?? nationalDefaults.carElectricConsumptionReduction,
    busThermalConsumptionReduction:
      projection.baisseConsommationTransportsCollectifs ?? nationalDefaults.busThermalConsumptionReduction,
    busElectricConsumptionReduction:
      projection.baisseConsommationTransportsCollectifs ?? nationalDefaults.busElectricConsumptionReduction,
    busGasConsumptionReduction:
      projection.baisseConsommationTransportsCollectifs ?? nationalDefaults.busGasConsumptionReduction,
    carBiofuelReduction: projection.baisseFacteurBiocarburants ?? nationalDefaults.carBiofuelReduction,
    busBiofuelReduction: projection.baisseFacteurBiocarburants ?? nationalDefaults.busBiofuelReduction,
    electricityFactorReduction:
      decarbonationElectricite ?? NO_EVOLUTION,
  }
  const populationFactor = ONE.plus(projection.evolutionPopulation)
  const commuteFactor =
    shares === undefined
      ? populationFactor
      : calculateCommuteGrowthFactor({ populationFactor, employmentFactor, shares })
  return {
    ...combination,
    projection: {
      ...projectPopulation({
      initial: state,
      final: chain.final,
      evolution: projection.evolutionPopulation,
      ...(outOfScope === undefined
        ? {}
        : {
            outOfScopeEmissions: projectOutOfScope({
              state,
              parameters,
              evolution,
              outOfScope,
              twoWheelerBiofuelReduction:
                projection.baisseFacteurBiocarburants ?? nationalDefaults.twoWheelerBiofuelReduction,
            }),
          }),
      scale: ({ state: toScale }) =>
        evolvePassengerState({ state: scalePassengerTransport({ state: toScale, factor: commuteFactor }), evolution }),
      calculateEmissions: calculatePassengerEmissions,
      calculateReduction: calculatePassengerEmissionsReduction,
    }),
      steps: detailPassengerProjection({
        afterLevers: chain.final,
        scaled: scalePassengerTransport({ state: chain.final, factor: commuteFactor }),
        evolution,
        electricityEntered: decarbonationElectricite !== undefined,
      }),
      horizonYear: anneeHorizon.toFixed(),
    },
  }
}

export { combinePassengerLevers }
export type { PassengerOutOfScope }
