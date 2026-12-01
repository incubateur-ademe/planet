import type { GoodsTransport } from '../../application/data/transport-marchandises/get-goods-transport.ts'
import { toGoodsTransportAssumptions } from '../../application/data/transport-marchandises/to-goods-transport-assumptions.ts'
import type { AppliedAssumptions } from '../../application/estimate/estimate-result.ts'
import { ECODRIVING_POTENTIAL } from './apply-transport-marchandises-efficacite.ts'

function toEcodrivingAssumption(): AppliedAssumptions {
  return {
    ecodrivingPotential: {
      value: ECODRIVING_POTENTIAL.toFixed(),
      source:
        'Documentation fonctionnelle (juin 2026), 7.3.9.4, p. 66 : potentiel fixé à 15 % ; le tableur donne environ 15 % (DonneesReference!D29). Le transport de personnes garde 10 % (7.3.4.3, p. 61)',
      limit:
        'Le guide ADEME EVE pour le transport de marchandises donne 5 à 15 % (10 % en moyenne), s’estompant à environ 3 % sur trois ans ; un seul potentiel pour tous les poids lourds alors que le guide distingue les activités',
    },
  }
}

function toAppliedAssumptions(goodsTransport: GoodsTransport): AppliedAssumptions {
  return { ...toGoodsTransportAssumptions(goodsTransport), ...toEcodrivingAssumption() }
}

export { toAppliedAssumptions }
