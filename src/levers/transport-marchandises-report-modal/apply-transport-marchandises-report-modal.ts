import type { FreightState } from '../../domain/freight-transport.ts'
import { quantity, type Fraction, type TonneKilometres } from '../../domain/units.ts'
import {
  RAIL_SHIFT_ADDED_RAIL_RATIO,
  RAIL_SHIFT_AVOIDED_ROAD_RATIO,
  WATERWAY_SHIFT_ADDED_WATERWAY_RATIO,
  WATERWAY_SHIFT_AVOIDED_ROAD_RATIO,
} from './report-modal-constants.ts'

function applyTransportMarchandisesReportModal({
  state,
  roadToRail,
  roadToWaterway,
  cyclologisticTonneKilometres,
}: {
  state: FreightState
  roadToRail: Fraction
  roadToWaterway: Fraction
  cyclologisticTonneKilometres: TonneKilometres
}): FreightState {
  const shiftableTonneKilometres = state.roadTonneKilometres.minus(cyclologisticTonneKilometres)
  const shiftedToRail = shiftableTonneKilometres.times(roadToRail)
  const shiftedToWaterway = shiftableTonneKilometres.times(roadToWaterway)
  const avoidedByRail = shiftedToRail.times(RAIL_SHIFT_AVOIDED_ROAD_RATIO)
  const avoidedByWaterway = shiftedToWaterway.times(WATERWAY_SHIFT_AVOIDED_ROAD_RATIO)
  const avoidedRoad = avoidedByRail.plus(avoidedByWaterway)
  const addedRail = shiftedToRail.times(RAIL_SHIFT_ADDED_RAIL_RATIO)
  const addedWaterway = shiftedToWaterway.times(WATERWAY_SHIFT_ADDED_WATERWAY_RATIO)
  const roadTonneKilometres = state.roadTonneKilometres.minus(avoidedRoad)
  const railTonneKilometres = state.railTonneKilometres.plus(addedRail)
  const waterwayTonneKilometres = state.waterwayTonneKilometres.plus(addedWaterway)
  return {
    ...state,
    roadTonneKilometres: quantity<'TonneKilometres'>(roadTonneKilometres.toFixed()),
    railTonneKilometres: quantity<'TonneKilometres'>(railTonneKilometres.toFixed()),
    waterwayTonneKilometres: quantity<'TonneKilometres'>(waterwayTonneKilometres.toFixed()),
  }
}

export { applyTransportMarchandisesReportModal }
