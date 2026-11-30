import { describe, expect, it } from 'vitest'
import { createTemporaryCsvDataSource, type DatasetFixture } from '../testing/temporary-csv-data-source.ts'
import { createCombiner } from './combine.ts'
import { createEstimator } from './estimate.ts'

const COMMUNES = [
  { code_commune: '01001', code_epci: '200000001', code_departement: '01', code_region: '84' },
  { code_commune: '75056', code_epci: '200000003', code_departement: '75', code_region: '11' },
]

function flow(commune: string, wasteCode: string, mode: string, tonnes: string) {
  return {
    flow_id: `${commune}:${wasteCode}:${mode}`,
    commune_code: commune,
    waste_code: wasteCode,
    treatment_mode: mode,
    tonnes_per_year: tonnes,
  }
}

const EMISSION_FACTORS: DatasetFixture = {
  keyColumn: 'waste_code',
  rows: [
    {
      waste_code: '20 03 01',
      storage_emission_factor_kg_per_tonne: '412',
      incineration_emission_factor_kg_per_tonne: '374',
    },
    {
      waste_code: '20 02 02',
      storage_emission_factor_kg_per_tonne: '',
      incineration_emission_factor_kg_per_tonne: '',
    },
  ],
}

function fixtures(flows: readonly ReturnType<typeof flow>[]) {
  return {
    'territoires/communes': { keyColumn: 'code_commune', rows: COMMUNES },
    'dechets/treatment-flows': { keyColumn: 'flow_id', rows: flows },
    'dechets/emission-factors': EMISSION_FACTORS,
  }
}

const FLOWS = [flow('01001', '20 03 01', 'storage', '1000'), flow('01001', '20 03 01', 'incineration', '500')]

const dataSource = createTemporaryCsvDataSource(fixtures(FLOWS))
const combine = createCombiner(dataSource)
const estimate = createEstimator(dataSource)

const EPCI = { level: 'epci', code: '200000001' } as const

const MODE_DE_TRAITEMENT = {
  fractionStockageVersIncineration: '0.2',
  fractionStockageVersValorisationMatiere: '0.1',
  fractionIncinerationVersValorisationMatiere: '0.1',
}

function scenario(parameters: object, territory: { level: string; code: string } = EPCI) {
  return { id: 'scenario_dechets', territory, parameters }
}

describe('createCombiner, scenario_dechets', () => {
  it('enchaîne le changement de mode puis la sobriété : 599 − 478,35 = 120,65 tCO2e', () => {
    const result = combine(
      scenario({ modeDeTraitement: MODE_DE_TRAITEMENT, sobriete: { fractionReduction: '0.1' } }),
    )._unsafeUnwrap()
    expect({
      reduction: result.reduction,
      baselineEmissions: result.baselineEmissions,
      steps: result.steps,
    }).toEqual({
      reduction: '120.65',
      baselineEmissions: '599',
      steps: [
        { lever: 'dechets_mode_de_traitement', reduction: '67.5', cumulativeReduction: '67.5' },
        { lever: 'dechets_sobriete', reduction: '53.15', cumulativeReduction: '120.65' },
      ],
    })
  })

  it('applique l’ordre de la méthode quelle que soit la place des blocs dans la requête', () => {
    const result = combine(
      scenario({ sobriete: { fractionReduction: '0.1' }, modeDeTraitement: MODE_DE_TRAITEMENT }),
    )._unsafeUnwrap()
    expect(result.steps.map(({ lever }) => lever)).toEqual([
      'dechets_mode_de_traitement',
      'dechets_sobriete',
    ])
  })

  it('applique une sobriété par mode sur l’état après le changement de mode : 236,01 tCO2e', () => {
    const result = combine(
      scenario({
        modeDeTraitement: MODE_DE_TRAITEMENT,
        sobriete: { fractionReductionStockage: '0.5', fractionReductionIncineration: '0.1' },
      }),
    )._unsafeUnwrap()
    expect([result.reduction, result.steps[1]?.reduction]).toEqual(['236.01', '168.51'])
  })

  it('donne le résultat du levier seul quand un seul levier est demandé', () => {
    const alone = estimate({
      id: 'dechets_sobriete',
      territory: EPCI,
      parameters: { fractionReduction: '0.1' },
    })._unsafeUnwrap()
    const combined = combine(scenario({ sobriete: { fractionReduction: '0.1' } }))._unsafeUnwrap()
    expect([combined.reduction, combined.steps]).toEqual([
      alone.reduction,
      [{ lever: 'dechets_sobriete', reduction: '59.9', cumulativeReduction: '59.9' }],
    ])
  })

  it('donne le résultat du levier seul pour le premier levier de la chaîne', () => {
    const alone = estimate({
      id: 'dechets_mode_de_traitement',
      territory: EPCI,
      parameters: MODE_DE_TRAITEMENT,
    })._unsafeUnwrap()
    const combined = combine(
      scenario({ modeDeTraitement: MODE_DE_TRAITEMENT, sobriete: { fractionReduction: '0.1' } }),
    )._unsafeUnwrap()
    expect(combined.steps[0]?.reduction).toBe(alone.reduction)
  })

  it('retire moins que la somme des deux leviers seuls : 120,65 tCO2e contre 67,5 + 59,9', () => {
    const modeAlone = estimate({
      id: 'dechets_mode_de_traitement',
      territory: EPCI,
      parameters: MODE_DE_TRAITEMENT,
    })._unsafeUnwrap()
    const sobrieteAlone = estimate({
      id: 'dechets_sobriete',
      territory: EPCI,
      parameters: { fractionReduction: '0.1' },
    })._unsafeUnwrap()
    const combined = combine(
      scenario({ modeDeTraitement: MODE_DE_TRAITEMENT, sobriete: { fractionReduction: '0.1' } }),
    )._unsafeUnwrap()
    expect([modeAlone.reduction, sobrieteAlone.reduction, combined.reduction]).toEqual([
      '67.5',
      '59.9',
      '120.65',
    ])
  })

  it('ne retire rien et ne renvoie aucune étape sans aucun levier', () => {
    const result = combine(scenario({}))._unsafeUnwrap()
    expect([result.reduction, result.baselineEmissions, result.steps]).toEqual(['0', '599', []])
  })

  it('additionne les communes d’un département et d’une région', () => {
    const region = combine(scenario({ sobriete: { fractionReduction: '0.1' } }, { level: 'region', code: '84' }))
    const departement = combine(
      scenario({ sobriete: { fractionReduction: '0.1' } }, { level: 'departement', code: '01' }),
    )
    expect([region, departement].map((result) => result._unsafeUnwrap().reduction)).toEqual(['59.9', '59.9'])
  })

  it('annonce le contournement, les limites des leviers demandés et l’absence de projection', () => {
    const result = combine(
      scenario({ modeDeTraitement: MODE_DE_TRAITEMENT, sobriete: { fractionReduction: '0.1' } }),
    )._unsafeUnwrap()
    expect(result.status).toBe('workaround')
    expect(result.limits.map(({ limit }) => limit)).toContain(
      'Estimation sur la base des données du territoire à date, sans projection dans le temps',
    )
    expect(result.limits.length).toBeGreaterThan(1)
  })

  it('annonce l’absence de projection même sans aucun levier', () => {
    const result = combine(scenario({}))._unsafeUnwrap()
    expect(result.limits.map(({ limit }) => limit)).toEqual([
      'Estimation sur la base des données du territoire à date, sans projection dans le temps',
    ])
  })

  it('annonce les jeux de données lus, sans le référentiel des communes', () => {
    const result = combine(scenario({ sobriete: { fractionReduction: '0.1' } }))._unsafeUnwrap()
    expect(result.datasets.map(({ dataset }) => dataset).toSorted()).toEqual([
      'dechets/emission-factors',
      'dechets/treatment-flows',
    ])
  })

  it('annonce le périmètre des sites de traitement', () => {
    const result = combine(scenario({}))._unsafeUnwrap()
    expect(result.appliedAssumptions['wasteScope']?.value).toBe(
      'sites de traitement situés dans le territoire',
    )
  })

  it('annonce les tonnes sans facteur d’émission, qu’aucun levier ne déplace', () => {
    const withUncovered = createCombiner(
      createTemporaryCsvDataSource(fixtures([...FLOWS, flow('01001', '20 02 02', 'storage', '1000')])),
    )
    const result = withUncovered(
      scenario({ modeDeTraitement: MODE_DE_TRAITEMENT, sobriete: { fractionReduction: '0.1' } }),
    )._unsafeUnwrap()
    expect([result.reduction, result.appliedAssumptions['wasteTonnesWithoutEmissionFactor']?.value]).toEqual([
      '120.65',
      '1000',
    ])
  })

  it('renvoie un résultat gelé, étapes comprises', () => {
    const result = combine(
      scenario({ modeDeTraitement: MODE_DE_TRAITEMENT, sobriete: { fractionReduction: '0.1' } }),
    )._unsafeUnwrap()
    expect([Object.isFrozen(result), Object.isFrozen(result.steps), Object.isFrozen(result.steps[0])]).toEqual([
      true,
      true,
      true,
    ])
  })

  it('renvoie zéro pour un EPCI sans site de traitement', () => {
    const result = combine(
      scenario({ sobriete: { fractionReduction: '0.1' } }, { level: 'epci', code: '200000003' }),
    )._unsafeUnwrap()
    expect([result.reduction, result.baselineEmissions]).toEqual(['0', '0'])
  })

  it('refuse un territoire absent de la géographie', () => {
    expect(combine(scenario({}, { level: 'region', code: '99' }))._unsafeUnwrapErr()).toMatchObject({
      kind: 'unknown_territory',
    })
  })

  it('refuse un jeu de flux illisible', () => {
    const broken = createCombiner(
      createTemporaryCsvDataSource(fixtures([flow('01001', '20 03 01', 'storage', 'beaucoup')])),
    )
    expect(broken(scenario({}))._unsafeUnwrapErr()).toMatchObject({
      kind: 'invalid_dataset',
      reason: 'unreadable',
    })
  })
})

describe('createCombiner, requête invalide', () => {
  function issuesOf(input: unknown) {
    return combine(input).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
  }

  it('refuse un scénario inconnu', () => {
    expect(issuesOf({ id: 'scenario_inconnu' })).toMatchObject([{ code: 'unknown_lever', parameter: 'id' }])
  })

  it('demande les paramètres', () => {
    expect(issuesOf({ id: 'scenario_dechets', territory: EPCI })).toMatchObject([
      { code: 'required', parameter: 'parameters' },
    ])
  })

  it('refuse un mélange de la réduction commune et d’une réduction par mode, avec des exemples', () => {
    const [issue] = issuesOf(
      scenario({ sobriete: { fractionReduction: '0.1', fractionReductionStockage: '0.1' } }),
    )
    expect(issue).toMatchObject({
      code: 'unknown_parameter',
      parameter: 'parameters.sobriete.fractionReductionStockage',
    })
    expect(issue?.message).toContain('par exemple { "fractionReduction": 0.1 }')
  })

  it('désigne le champ en cause pour une fraction hors bornes', () => {
    expect(
      issuesOf(
        scenario({ modeDeTraitement: { ...MODE_DE_TRAITEMENT, fractionStockageVersIncineration: '1.5' } }),
      ),
    ).toMatchObject([
      { code: 'out_of_range', parameter: 'parameters.modeDeTraitement.fractionStockageVersIncineration' },
    ])
  })

  it('refuse de déplacer plus de 100 % du stockage', () => {
    expect(
      issuesOf(
        scenario({
          modeDeTraitement: {
            ...MODE_DE_TRAITEMENT,
            fractionStockageVersIncineration: '0.7',
            fractionStockageVersValorisationMatiere: '0.4',
          },
        }),
      ),
    ).toMatchObject([
      {
        code: 'invalid_combination',
        parameter: 'parameters.modeDeTraitement.fractionStockageVersValorisationMatiere',
      },
    ])
  })

  it('refuse un bloc de levier inconnu', () => {
    expect(issuesOf(scenario({ transport: {} }))).toMatchObject([
      { code: 'unknown_parameter', parameter: 'parameters.transport' },
    ])
  })
})
