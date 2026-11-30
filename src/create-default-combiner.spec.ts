import { describe, expect, it } from 'vitest'
import { createDefaultCombiner } from './create-default-combiner.ts'
import { createDefaultEstimator } from './create-default-estimator.ts'

const TERRITORY = { level: 'region', code: '84' }

const MODE_DE_TRAITEMENT = {
  fractionStockageVersIncineration: '0.3',
  fractionStockageVersValorisationMatiere: '0.1',
  fractionIncinerationVersValorisationMatiere: '0.05',
}

const SOBRIETE = { fractionReductionStockage: '0.1', fractionReductionIncineration: '0.2' }

const combine = createDefaultCombiner()
const estimate = createDefaultEstimator()

describe('createDefaultCombiner', () => {
  it('enchaîne les deux leviers sur les données livrées avec le paquet, région 84', () => {
    const result = combine({
      id: 'scenario_dechets',
      territory: TERRITORY,
      parameters: { modeDeTraitement: MODE_DE_TRAITEMENT, sobriete: SOBRIETE },
    })._unsafeUnwrap()
    expect({
      reduction: result.reduction,
      baselineEmissions: result.baselineEmissions,
      steps: result.steps,
      status: result.status,
    }).toEqual({
      reduction: '196173.69',
      baselineEmissions: '814650.09',
      steps: [
        { lever: 'dechets_mode_de_traitement', reduction: '60211.95', cumulativeReduction: '60211.95' },
        { lever: 'dechets_sobriete', reduction: '135961.75', cumulativeReduction: '196173.69' },
      ],
      status: 'workaround',
    })
  })

  it('donne pour premier levier celui du levier seul, et moins que la somme des deux leviers seuls', () => {
    const modeAlone = estimate({ id: 'dechets_mode_de_traitement', territory: TERRITORY, parameters: MODE_DE_TRAITEMENT })._unsafeUnwrap()
    const sobrieteAlone = estimate({ id: 'dechets_sobriete', territory: TERRITORY, parameters: SOBRIETE })._unsafeUnwrap()
    expect([modeAlone.reduction, sobrieteAlone.reduction]).toEqual(['60211.95', '138053.55'])
  })

  it('annonce les jeux de données livrés avec leur source et leur millésime', () => {
    const result = combine({ id: 'scenario_dechets', territory: TERRITORY, parameters: {} })._unsafeUnwrap()
    expect(result.datasets.map(({ dataset }) => dataset).toSorted()).toEqual([
      'dechets/emission-factors',
      'dechets/treatment-flows',
    ])
    expect(result.datasets.every(({ source, vintage }) => source !== '' && vintage !== '')).toBe(true)
  })

  it('refuse une requête invalide sans calculer', () => {
    expect(combine({ id: 'scenario_dechets' })._unsafeUnwrapErr()).toMatchObject({ kind: 'invalid_request' })
  })

  it('projette la population sur les données livrées : +4 % donnent 643 215,46 tCO2e en région 84', () => {
    const result = combine({
      id: 'scenario_dechets',
      territory: TERRITORY,
      parameters: {
        modeDeTraitement: MODE_DE_TRAITEMENT,
        sobriete: SOBRIETE,
        projection: { evolutionPopulation: '0.04' },
      },
    })._unsafeUnwrap()
    expect(result.projection).toEqual({
      populationFactor: '1.04',
      projectedEmissions: '643215.46',
      netReduction: '171434.64',
    })
  })
})

