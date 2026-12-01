import {
  calculatePassengerEmissions,
  calculatePassengerEmissionsReduction,
  scalePassengerTransport,
  type PassengerState,
} from '../domain/passenger-transport.ts'
import { applyTransportPersonnesEfficacite } from '../levers/transport-personnes-efficacite/index.ts'
import { applyTransportPersonnesElectrification } from '../levers/transport-personnes-electrification/index.ts'
import { applyTransportPersonnesReportModal } from '../levers/transport-personnes-report-modal/index.ts'
import { applyTransportPersonnesSobrieteDeplacements } from '../levers/transport-personnes-sobriete-deplacements/index.ts'
import { chainStages, toOutput, type Stage } from './chain-stages.ts'
import type { LeverCombination } from './combination.ts'
import { projectPopulation } from './project-population.ts'
import type { ScenarioPersonnesRequest } from './scenario-personnes-request.ts'

type PassengerStage = Stage<PassengerState>

type PassengerParameters = ScenarioPersonnesRequest['parameters']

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

function combinePassengerLevers({
  state,
  parameters,
}: {
  state: PassengerState
  parameters: PassengerParameters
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
  return {
    ...combination,
    projection: projectPopulation({
      initial: state,
      final: chain.final,
      evolution: projection.evolutionPopulation,
      scale: scalePassengerTransport,
      calculateEmissions: calculatePassengerEmissions,
      calculateReduction: calculatePassengerEmissionsReduction,
    }),
  }
}

export { combinePassengerLevers }
