import type BigNumber from 'bignumber.js'
import type { Result } from 'neverthrow'
import { readNationalAssumption } from '../application/data/snbc3-hypotheses-nationales/read-national-assumption.ts'
import type { AppliedAssumption } from '../application/estimate/estimate-result.ts'
import { toBig } from '../domain/big-number.ts'
import type { DataSource, DataSourceError } from '../domain/data-source.ts'

// Source : fichier SNBC3_Hypotheses_AMS_Run3.xlsx, feuille Energie, ligne 100 : le taux d'incorporation de biométhane est donné à partir de 2023, année de référence du facteur d'émission du gaz de la Base Empreinte (choix de conception, non validé)
const BIOMETHANE_REFERENCE_YEAR = toBig('2023')

function readDefaultGasDecarbonation({
  dataSource,
  year,
}: {
  dataSource: DataSource
  year: BigNumber
}): Result<BigNumber, DataSourceError> {
  return readNationalAssumption({ dataSource, series: 'biomethane_share', year }).andThen((biomethane) =>
    readNationalAssumption({
      dataSource,
      series: 'biomethane_share',
      year: BIOMETHANE_REFERENCE_YEAR,
    }).map((referenceBiomethane) => biomethane.minus(referenceBiomethane)),
  )
}

function toDefaultGasAssumption({ share, sheet }: { share: BigNumber; sheet: string }): AppliedAssumption {
  return {
    value: share.toFixed(),
    source: `Hypothèses de la SNBC3 (run 3), feuille Energie, ligne 100 : baisse du facteur du gaz = part de biométhane à l’année d’horizon − part de 2023, interpolée linéairement ; feuille ${sheet} du tableur PlanET, bloc « Evolution du mix gazier » : FE gaz × (1 − (part future − part actuelle))`,
    limit:
      'La part actuelle de biogaz du facteur de la Base Empreinte est prise égale à celle de 2023 de la SNBC3 ; le fichier ne donne pas sa licence ; paramètre d’évolution nationale fixé par la méthode, qui ne se saisit pas',
  }
}

export { readDefaultGasDecarbonation, toDefaultGasAssumption }
