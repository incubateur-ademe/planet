import { quantity } from '../../domain/units.ts'
import type { Fraction, TonneKilometres } from '../../domain/units.ts'

// Source : TrsptMarch_ReportModal, formes de la formule et B13 : « Les facteurs 0,8064, 1,0164, … sont issus de l'analyse du programme CEE REMOVE » ; part des t.km routières évitées par t.km reportée vers le ferroviaire, introuvable dans les documents REMOVE lus
const RAIL_SHIFT_AVOIDED_ROAD_RATIO: Fraction = quantity<'Fraction'>('0.8064')

// Source : TrsptMarch_ReportModal, formes de la formule et B13 : t.km ferroviaires créées par t.km reportée vers le ferroviaire (augmentation de distance), introuvable dans les documents REMOVE lus
const RAIL_SHIFT_ADDED_RAIL_RATIO: Fraction = quantity<'Fraction'>('1.0164')

// Source : TrsptMarch_ReportModal, formes de la formule et B13 : part des t.km routières évitées par t.km reportée vers le fluvial, introuvable dans les documents REMOVE lus
const WATERWAY_SHIFT_AVOIDED_ROAD_RATIO: Fraction = quantity<'Fraction'>('0.8176')

// Source : TrsptMarch_ReportModal, formes de la formule et B13 : t.km fluviales créées par t.km reportée vers le fluvial, introuvable dans les documents REMOVE lus
const WATERWAY_SHIFT_ADDED_WATERWAY_RATIO: Fraction = quantity<'Fraction'>('0.9576')

// Source : ParametreDeterminants!A36 « Tonnes.km de TRM passées de la route à des modes actifs » : le tableur ne donne ni valeur par défaut ni valeur SNBC 3, zéro quand la requête n'en donne pas (choix de conception, non validé)
const DEFAULT_CYCLOLOGISTIC_TONNE_KILOMETRES: TonneKilometres = quantity<'TonneKilometres'>('0')

export {
  DEFAULT_CYCLOLOGISTIC_TONNE_KILOMETRES,
  RAIL_SHIFT_ADDED_RAIL_RATIO,
  RAIL_SHIFT_AVOIDED_ROAD_RATIO,
  WATERWAY_SHIFT_ADDED_WATERWAY_RATIO,
  WATERWAY_SHIFT_AVOIDED_ROAD_RATIO,
}
