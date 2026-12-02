import { describe, expect, it } from 'vitest'
import { toBig } from '../domain/big-number.ts'
import { createTemporaryCsvDataSource, type DatasetFixture } from '../testing/temporary-csv-data-source.ts'
import { createCombiner } from './combine.ts'
import { createEstimator } from './estimate.ts'

const COMMUNES = [
  { code_commune: '01001', code_epci: '200000001', code_departement: '01', code_region: '84' },
  { code_commune: '75056', code_epci: '200000003', code_departement: '75', code_region: '11' },
  { code_commune: '2A004', code_epci: '200000004', code_departement: '2A', code_region: '94' },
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
  it.each([
    ['region', '94'],
    ['departement', '2B'],
    ['epci', '200000004'],
  ] as const)('refuse le territoire corse %s %s, hors du périmètre de PlanET V1', (level, code) => {
    expect(combine(scenario({ sobriete: { fractionReduction: '0.1' } }, { level, code }))._unsafeUnwrapErr()).toEqual({
      kind: 'territory_out_of_scope',
      level,
      code,
    })
  })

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

  it('ne reprend pas la limite « Deux leviers cumulés », que la combinaison lève', () => {
    const alone = estimate({
      id: 'dechets_sobriete',
      territory: EPCI,
      parameters: { fractionReduction: '0.1' },
    })._unsafeUnwrap()
    const combined = combine(
      scenario({ modeDeTraitement: MODE_DE_TRAITEMENT, sobriete: { fractionReduction: '0.1' } }),
    )._unsafeUnwrap()
    expect(alone.limits.map(({ limit }) => limit)).toContain('Deux leviers cumulés')
    expect(combined.limits.map(({ limit }) => limit)).not.toContain('Deux leviers cumulés')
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

describe('createCombiner, projection de la population', () => {
  const WITH_LEVERS = {
    modeDeTraitement: MODE_DE_TRAITEMENT,
    sobriete: { fractionReduction: '0.1' },
  }

  it('applique l’évolution de la population après les leviers : +5 % donnent 502,27 tCO2e projetées', () => {
    const result = combine(
      scenario({ ...WITH_LEVERS, projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } }),
    )._unsafeUnwrap()
    expect({ reduction: result.reduction, projection: { ...result.projection, steps: undefined } }).toEqual({
      reduction: '120.65',
      projection: { horizonYear: '2030', populationFactor: '1.05', projectedEmissions: '502.27', netReduction: '96.73' },
    })
  })

  it('ne change ni la réduction ni les étapes des leviers', () => {
    const without = combine(scenario(WITH_LEVERS))._unsafeUnwrap()
    const withProjection = combine(
      scenario({ ...WITH_LEVERS, projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } }),
    )._unsafeUnwrap()
    expect([withProjection.reduction, withProjection.steps]).toEqual([without.reduction, without.steps])
  })

  it('projette l’état de départ quand aucun levier n’est demandé : 599 × 1,05 = 628,95 tCO2e', () => {
    const result = combine(scenario({ projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } }))._unsafeUnwrap()
    expect([result.reduction, { ...result.projection, steps: undefined }]).toEqual([
      '0',
      { horizonYear: '2030', populationFactor: '1.05', projectedEmissions: '628.95', netReduction: '-29.95' },
    ])
  })

  it('projette une baisse de la population : −10 % donnent un facteur de 0,9', () => {
    const result = combine(scenario({ ...WITH_LEVERS, projection: { evolutionPopulation: '-0.1', anneeHorizon: 2030 } }))._unsafeUnwrap()
    expect({ ...result.projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '0.9',
      projectedEmissions: '430.52',
      netReduction: '168.49',
    })
  })

  it('garde le facteur exact, sans l’arrondir à deux décimales', () => {
    const result = combine(scenario({ projection: { evolutionPopulation: '0.0123', anneeHorizon: 2030 } }))._unsafeUnwrap()
    expect(result.projection?.populationFactor).toBe('1.0123')
  })

  it('ne renvoie aucune projection quand le bloc est absent, et annonce l’absence de projection', () => {
    const result = combine(scenario(WITH_LEVERS))._unsafeUnwrap()
    expect('projection' in result).toBe(false)
    expect(result.limits.map(({ limit }) => limit)).toContain(
      'Estimation sur la base des données du territoire à date, sans projection dans le temps',
    )
  })

  it('annonce la limite de la projection à la place de l’absence de projection', () => {
    const result = combine(
      scenario({ ...WITH_LEVERS, projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } }),
    )._unsafeUnwrap()
    const limits = result.limits.map(({ limit }) => limit)
    expect(limits).toContain('Projection limitée à la population des sites de traitement')
    expect(limits).not.toContain(
      'Estimation sur la base des données du territoire à date, sans projection dans le temps',
    )
  })

  it('annonce la valeur saisie et sa source parmi les hypothèses appliquées', () => {
    const result = combine(scenario({ projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } }))._unsafeUnwrap()
    expect(result.appliedAssumptions['populationEvolution']).toMatchObject({ value: '0.05' })
    expect(result.appliedAssumptions['populationEvolution']?.source).toContain('saisie')
  })

  it('renvoie une projection gelée', () => {
    const result = combine(scenario({ projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } }))._unsafeUnwrap()
    expect(Object.isFrozen(result.projection)).toBe(true)
  })

  function issuesOf(input: unknown) {
    return combine(input).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
  }

  it('demande l’évolution quand le bloc de projection est vide', () => {
    expect(issuesOf(scenario({ projection: {} }))).toMatchObject([
      { code: 'required', parameter: 'parameters.projection.evolutionPopulation' },
      { code: 'required', parameter: 'parameters.projection.anneeHorizon' },
    ])
  })

  it('refuse une baisse de plus de 100 %, avec un message qui donne des exemples', () => {
    const [issue] = issuesOf(scenario({ projection: { evolutionPopulation: '-1.5', anneeHorizon: 2030 } }))
    expect(issue).toMatchObject({
      code: 'out_of_range',
      parameter: 'parameters.projection.evolutionPopulation',
    })
    expect(issue?.message).toContain('par exemple 0.05 pour une hausse de 5 %')
    expect(issue?.message).toContain('-0.05 pour une baisse de 5 %')
  })

  it('refuse une évolution qui n’est pas décimale', () => {
    expect(issuesOf(scenario({ projection: { evolutionPopulation: 'abc', anneeHorizon: 2030 } }))).toMatchObject([
      { code: 'not_a_decimal', parameter: 'parameters.projection.evolutionPopulation' },
    ])
  })

  it('refuse un champ inconnu du bloc de projection', () => {
    expect(issuesOf(scenario({ projection: { evolutionPopulation: '0.05', anneeHorizon: 2030, horizon: 2030 } }))).toMatchObject([
      { code: 'unknown_parameter', parameter: 'parameters.projection.horizon' },
    ])
  })
})

const FREIGHT_REGIONS: DatasetFixture = {
  keyColumn: 'code_region',
  level: 'region',
  rows: [
    {
      code_region: '84',
      billion_tonne_kilometres: '0.001',
      heavy_vehicle_fleet: '100',
      zero_emission_heavy_vehicle_fleet: '25',
      diesel_emission_factor_g_per_vehicle_km: '648',
      diesel_unclassified_share: '0',
    },
  ],
}

const TRAJECTORY_ROWS = [
  ['consumption_diesel', '2023', '30'],
  ['consumption_diesel', '2030', '27'],
  ['consumption_electric', '2023', '100'],
  ['consumption_electric', '2030', '90'],
  ['consumption_diesel', '2035', '24'],
  ['consumption_electric', '2035', '80'],
  ['consumption_gas', '2023', '40'],
  ['consumption_gas', '2030', '36'],
  ['consumption_gas', '2035', '32'],
  ['biofuel_incorporation_diesel', '2035', '0.2'],
  ['biofuel_incorporation_diesel', '2023', '0.1'],
  ['biofuel_incorporation_diesel', '2030', '0.15'],
].map(([series = '', year = '', value = '']) => ({
  trajectory_id: `${series}:${year}`,
  series,
  year,
  value,
}))

const freightDataSource = createTemporaryCsvDataSource({
  'territoires/communes': { keyColumn: 'code_commune', rows: [{ code_commune: '01001', code_epci: '200000001', code_departement: '01', code_region: '84' }] },
  'transport-marchandises/regions': FREIGHT_REGIONS,
  'snbc3-poids-lourds/trajectories': { keyColumn: 'trajectory_id', rows: TRAJECTORY_ROWS },
})
const combineFreight = createCombiner(freightDataSource)
const estimateFreight = createEstimator(freightDataSource)

const REGION = { level: 'region', code: '84' } as const

const SOBRIETE_LOGISTIQUE = { fractionReductionTransportRoutier: '0.1' }
const REPORT_MODAL = { fractionRouteVersFerroviaire: '0.1', fractionRouteVersFluvial: '0.05' }
const EFFICACITE = { fractionApplicationEcoconduite: '1', augmentationTauxChargement: '0' }
const ELECTRIFICATION = { fractionParcElectrifieSupplementaire: '0.2' }

const ALL_FREIGHT_LEVERS = {
  sobrieteLogistique: SOBRIETE_LOGISTIQUE,
  reportModal: REPORT_MODAL,
  efficacite: EFFICACITE,
  electrification: ELECTRIFICATION,
}

function freightScenario(parameters: object, territory: { level: string; code: string } = REGION) {
  return { id: 'scenario_marchandises', territory, parameters }
}

describe('createCombiner, scenario_marchandises', () => {
  it('enchaîne les quatre leviers : 27,3 tCO2e évitées sur 67,87', () => {
    const result = combineFreight(freightScenario(ALL_FREIGHT_LEVERS))._unsafeUnwrap()
    expect({
      reduction: result.reduction,
      baselineEmissions: result.baselineEmissions,
      steps: result.steps,
    }).toEqual({
      reduction: '27.3',
      baselineEmissions: '67.87',
      steps: [
        { lever: 'transport_marchandises_sobriete_logistique', reduction: '6.79', cumulativeReduction: '6.79' },
        { lever: 'transport_marchandises_report_modal', reduction: '5.94', cumulativeReduction: '12.73' },
        { lever: 'transport_marchandises_efficacite', reduction: '8.05', cumulativeReduction: '20.78' },
        { lever: 'transport_marchandises_electrification', reduction: '6.52', cumulativeReduction: '27.3' },
      ],
    })
  })

  it('applique l’ordre de la figure 8-5 quelle que soit la place des blocs dans la requête', () => {
    const result = combineFreight(
      freightScenario({
        electrification: ELECTRIFICATION,
        efficacite: EFFICACITE,
        reportModal: REPORT_MODAL,
        sobrieteLogistique: SOBRIETE_LOGISTIQUE,
      }),
    )._unsafeUnwrap()
    expect(result.steps.map(({ lever }) => lever)).toEqual([
      'transport_marchandises_sobriete_logistique',
      'transport_marchandises_report_modal',
      'transport_marchandises_efficacite',
      'transport_marchandises_electrification',
    ])
  })

  it('retire moins que la somme des quatre leviers seuls : 27,3 tCO2e contre 33,27', () => {
    const alone = [
      estimateFreight({
        id: 'transport_marchandises_sobriete_logistique',
        territory: REGION,
        parameters: SOBRIETE_LOGISTIQUE,
      }),
      estimateFreight({ id: 'transport_marchandises_report_modal', territory: REGION, parameters: REPORT_MODAL }),
      estimateFreight({ id: 'transport_marchandises_efficacite', territory: REGION, parameters: EFFICACITE }),
      estimateFreight({
        id: 'transport_marchandises_electrification',
        territory: REGION,
        parameters: ELECTRIFICATION,
      }),
    ].map((result) => result._unsafeUnwrap().reduction)
    expect(alone).toEqual(['6.79', '6.6', '10.18', '9.7'])
  })

  it('donne le résultat du levier seul pour le premier levier de la chaîne', () => {
    const alone = estimateFreight({
      id: 'transport_marchandises_sobriete_logistique',
      territory: REGION,
      parameters: SOBRIETE_LOGISTIQUE,
    })._unsafeUnwrap()
    const combined = combineFreight(freightScenario(ALL_FREIGHT_LEVERS))._unsafeUnwrap()
    expect(combined.steps[0]?.reduction).toBe(alone.reduction)
  })

  it('donne le résultat du levier seul quand un seul levier est demandé', () => {
    const result = combineFreight(freightScenario({ reportModal: REPORT_MODAL }))._unsafeUnwrap()
    expect([result.reduction, result.steps.map(({ lever }) => lever)]).toEqual([
      '6.6',
      ['transport_marchandises_report_modal'],
    ])
  })

  it('ne retire rien et ne renvoie aucune étape sans aucun levier', () => {
    const result = combineFreight(freightScenario({}))._unsafeUnwrap()
    expect([result.reduction, result.baselineEmissions, result.steps]).toEqual(['0', '67.87', []])
  })

  it('retire les t.km de cyclo-logistique de la route courante : 28,91 tCO2e pour 400 000 t.km', () => {
    const result = combineFreight(
      freightScenario({
        reportModal: {
          fractionRouteVersFerroviaire: '1',
          fractionRouteVersFluvial: '0',
          tonnesKilometresCyclologistique: '400000',
        },
      }),
    )._unsafeUnwrap()
    expect(result.reduction).toBe('28.91')
  })

  it('plafonne l’électrification à la part thermique du parc : 90 % demandés dans un parc à 25 % de zéro émission', () => {
    const result = combineFreight(
      freightScenario({ electrification: { fractionParcElectrifieSupplementaire: '0.9' } }),
    )._unsafeUnwrap()
    expect(result.reduction).toBe('36.39')
    expect(result.appliedAssumptions['additionalElectrifiedFleetFraction']?.value).toBe('0.75')
  })

  it('annonce les hypothèses des données, des modes reportés et de la cyclo-logistique par défaut', () => {
    const result = combineFreight(freightScenario({ reportModal: REPORT_MODAL }))._unsafeUnwrap()
    expect(Object.keys(result.appliedAssumptions)).toEqual(
      expect.arrayContaining([
        'includeInternationalFlows',
        'heavyVehicleThermalEmissionFactor',
        'railFreightEmissionFactor',
        'waterwayFreightEmissionFactor',
        'cyclologisticTonneKilometres',
      ]),
    )
  })

  it('n’annonce pas la cyclo-logistique par défaut quand elle est saisie', () => {
    const result = combineFreight(
      freightScenario({ reportModal: { ...REPORT_MODAL, tonnesKilometresCyclologistique: '1' } }),
    )._unsafeUnwrap()
    expect(Object.keys(result.appliedAssumptions)).not.toContain('cyclologisticTonneKilometres')
  })

  it('annonce le contournement et les limites de données, même sans le levier de sobriété', () => {
    const result = combineFreight(freightScenario({ electrification: ELECTRIFICATION }))._unsafeUnwrap()
    const limits = result.limits.map(({ limit }) => limit)
    expect(result.status).toBe('workaround')
    expect(limits).toContain('Parc immatriculé, pas circulant')
    expect(limits).toContain('Estimation sur la base des données du territoire à date, sans projection dans le temps')
    expect(limits).not.toContain('Limites des données')
  })

  it('annonce les limites propres à chaque levier demandé', () => {
    const result = combineFreight(freightScenario(ALL_FREIGHT_LEVERS))._unsafeUnwrap()
    const limits = result.limits.map(({ limit }) => limit)
    expect(limits).toEqual(
      expect.arrayContaining(["Coefficients d'une analyse non publiée", 'Potentiel moyen', 'Facteur électrique ancien']),
    )
  })

  it('annonce le jeu de données lu', () => {
    const result = combineFreight(freightScenario({}))._unsafeUnwrap()
    expect(result.datasets.map(({ dataset }) => dataset)).toEqual(['transport-marchandises/regions'])
  })

  it('renvoie un résultat gelé', () => {
    const result = combineFreight(freightScenario(ALL_FREIGHT_LEVERS))._unsafeUnwrap()
    expect([Object.isFrozen(result), Object.isFrozen(result.steps), Object.isFrozen(result.limits)]).toEqual([
      true,
      true,
      true,
    ])
  })

  it.each([
    ['un département', { level: 'departement', code: '01' }],
    ['un EPCI', { level: 'epci', code: '200000001' }],
  ])('refuse %s : seul le niveau région est calculé', (_label, territory) => {
    expect(combineFreight(freightScenario({}, territory))._unsafeUnwrapErr()).toMatchObject({
      kind: 'level_not_computed',
    })
  })

  it('refuse une région absente des données', () => {
    expect(combineFreight(freightScenario({}, { level: 'region', code: '99' }))._unsafeUnwrapErr()).toMatchObject({
      kind: 'missing_data',
    })
  })
})

describe('createCombiner, scenario_marchandises, requête invalide', () => {
  function issuesOf(input: unknown) {
    return combineFreight(input).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
  }

  it('désigne le champ en cause pour une fraction hors bornes', () => {
    expect(
      issuesOf(freightScenario({ reportModal: { ...REPORT_MODAL, fractionRouteVersFerroviaire: '1.5' } })),
    ).toMatchObject([
      { code: 'out_of_range', parameter: 'parameters.reportModal.fractionRouteVersFerroviaire' },
    ])
  })

  it('refuse de reporter plus de 100 % des t.km routières', () => {
    expect(
      issuesOf(
        freightScenario({
          reportModal: { fractionRouteVersFerroviaire: '0.7', fractionRouteVersFluvial: '0.4' },
        }),
      ),
    ).toMatchObject([{ code: 'invalid_combination', parameter: 'parameters.reportModal.fractionRouteVersFluvial' }])
  })

  it('refuse les anciens noms anglais et demande les nouveaux', () => {
    const issues = issuesOf(
      freightScenario({ reportModal: { roadToRailFraction: '0.1', roadToWaterwayFraction: '0' } }),
    )
    expect(issues.map(({ code }) => code).toSorted()).toEqual(['required', 'required', 'unknown_parameter'])
    expect(issues.map(({ parameter }) => parameter)).toContain('parameters.reportModal.fractionRouteVersFerroviaire')
  })

  it('demande les champs obligatoires d’un bloc', () => {
    expect(issuesOf(freightScenario({ efficacite: {} }))).toMatchObject([
      { code: 'required', parameter: 'parameters.efficacite.fractionApplicationEcoconduite' },
      { code: 'required', parameter: 'parameters.efficacite.augmentationTauxChargement' },
    ])
  })

  it('refuse un bloc de levier inconnu', () => {
    expect(issuesOf(freightScenario({ transport: {} }))).toMatchObject([
      { code: 'unknown_parameter', parameter: 'parameters.transport' },
    ])
  })
})

describe('createCombiner, scenario_marchandises, projection de la population', () => {
  const PROJECTION_LIMIT = 'Projection limitée à la population, à la consommation des poids lourds et aux biocarburants'
  const NO_PROJECTION_LIMIT =
    'Estimation sur la base des données du territoire à date, sans projection dans le temps'

  it('ne change ni la réduction ni les étapes des leviers', () => {
    const without = combineFreight(freightScenario(ALL_FREIGHT_LEVERS))._unsafeUnwrap()
    const withProjection = combineFreight(
      freightScenario({ ...ALL_FREIGHT_LEVERS, projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } }),
    )._unsafeUnwrap()
    expect([withProjection.reduction, withProjection.steps]).toEqual([without.reduction, without.steps])
  })

  it('projette une baisse de la population : −10 % donnent un facteur de 0,9', () => {
    const result = combineFreight(
      freightScenario({ ...ALL_FREIGHT_LEVERS, projection: { evolutionPopulation: '-0.1', anneeHorizon: 2030 } }),
    )._unsafeUnwrap()
    expect(result.projection).toMatchObject({ horizonYear: '2030', populationFactor: '0.9' })
  })

  it('ne renvoie aucune projection quand le bloc est absent, et annonce l’absence de projection', () => {
    const result = combineFreight(freightScenario(ALL_FREIGHT_LEVERS))._unsafeUnwrap()
    const limits = result.limits.map(({ limit }) => limit)
    expect('projection' in result).toBe(false)
    expect(limits).toContain(NO_PROJECTION_LIMIT)
    expect(limits).not.toContain(PROJECTION_LIMIT)
  })

  it('annonce la limite de la projection à la place de l’absence de projection', () => {
    const result = combineFreight(
      freightScenario({ ...ALL_FREIGHT_LEVERS, projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } }),
    )._unsafeUnwrap()
    const limits = result.limits.map(({ limit }) => limit)
    expect(limits).toContain(PROJECTION_LIMIT)
    expect(limits).not.toContain(NO_PROJECTION_LIMIT)
  })

  it('annonce la valeur saisie et sa source parmi les hypothèses appliquées', () => {
    const result = combineFreight(freightScenario({ projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } }))._unsafeUnwrap()
    expect(result.appliedAssumptions['populationEvolution']).toMatchObject({ value: '0.05' })
    expect(result.appliedAssumptions['populationEvolution']?.source).toContain('saisie')
  })

  it('renvoie une projection gelée', () => {
    const result = combineFreight(freightScenario({ projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } }))._unsafeUnwrap()
    expect(Object.isFrozen(result.projection)).toBe(true)
  })

  function issuesOf(input: unknown) {
    return combineFreight(input).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
  }

  it('demande l’évolution quand le bloc de projection est vide', () => {
    expect(issuesOf(freightScenario({ projection: {} }))).toMatchObject([
      { code: 'required', parameter: 'parameters.projection.evolutionPopulation' },
      { code: 'required', parameter: 'parameters.projection.anneeHorizon' },
    ])
  })

  it('refuse une baisse de plus de 100 %, avec un message qui donne des exemples', () => {
    const [issue] = issuesOf(freightScenario({ projection: { evolutionPopulation: '-1.5', anneeHorizon: 2030 } }))
    expect(issue).toMatchObject({ code: 'out_of_range', parameter: 'parameters.projection.evolutionPopulation' })
    expect(issue?.message).toContain('par exemple 0.05 pour une hausse de 5 %')
  })
})

describe('createCombiner, scenario_marchandises, baisse de consommation à l’horizon', () => {
  const CONSUMPTION_LIMIT =
    'Projection limitée à la population, à la consommation des poids lourds et aux biocarburants'

  function projectionOf(parameters: object) {
    return combineFreight(freightScenario(parameters))._unsafeUnwrap()
  }

  it('applique les ratios de consommation 0,9 et de biocarburant 0,95 après la population : 37,09 tCO2e projetées et 30,78 évitées', () => {
    const result = projectionOf({
      ...ALL_FREIGHT_LEVERS,
      projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 },
    })
    expect({ ...result.projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '1.05',
      projectedEmissions: '37.09',
      netReduction: '30.78',
    })
  })

  describe('valeurs saisies à la place de la SNBC3', () => {
    const SAME_AS_DATASET = {
      baisseConsommationPoidsLourdsThermiques: '0.1',
      baisseConsommationPoidsLourdsElectriques: '0.1',
      hausseIncorporationBiocarburants: '0.05',
    }

    function enteredProjection(entered: object) {
      return projectionOf({
        ...ALL_FREIGHT_LEVERS,
        projection: { evolutionPopulation: '0.05', anneeHorizon: 2030, ...entered },
      })
    }

    function enteredIssues(entered: object) {
      return combineFreight(
        freightScenario({ ...ALL_FREIGHT_LEVERS, projection: { evolutionPopulation: '0.05', anneeHorizon: 2030, ...entered } }),
      ).match(
        () => [],
        (error) => (error.kind === 'invalid_request' ? error.issues : []),
      )
    }

    it('redonne le résultat de la SNBC3 avec les mêmes valeurs saisies : 37,09 tCO2e projetées et 30,78 évitées', () => {
      expect(enteredProjection(SAME_AS_DATASET).projection).toMatchObject({
        projectedEmissions: '37.09',
        netReduction: '30.78',
      })
    })

    it('applique une consommation saisie : −20 % du diesel au lieu de −10 % baisse les émissions projetées', () => {
      const lower = toBig(enteredProjection({ ...SAME_AS_DATASET, baisseConsommationPoidsLourdsThermiques: '0.2' }).projection?.projectedEmissions ?? '')
      expect(lower.isLessThan('37.09')).toBe(true)
    })

    it('annonce chaque valeur saisie et sa source : ratio 0,8, 0,9 et 0,96', () => {
      const { appliedAssumptions } = enteredProjection({
        baisseConsommationPoidsLourdsThermiques: '0.2',
        baisseConsommationPoidsLourdsElectriques: '0.1',
        hausseIncorporationBiocarburants: '0.04',
      })
      expect([
        appliedAssumptions['thermalConsumptionRatio']?.value,
        appliedAssumptions['electricConsumptionRatio']?.value,
        appliedAssumptions['biofuelEmissionFactorRatio']?.value,
      ]).toEqual(['0.8', '0.9', '0.96'])
      expect(appliedAssumptions['thermalConsumptionRatio']?.source).toContain('Valeur saisie')
      expect(appliedAssumptions['biofuelEmissionFactorRatio']?.source).toContain('Valeur saisie')
    })

    it('garde l’origine SNBC3 d’une valeur non saisie', () => {
      const { appliedAssumptions } = enteredProjection({ baisseConsommationPoidsLourdsThermiques: '0.2' })
      expect([
        appliedAssumptions['thermalConsumptionRatio']?.source.includes('Valeur saisie'),
        appliedAssumptions['electricConsumptionRatio']?.source.includes('run 3'),
      ]).toEqual([true, true])
    })

    it.each([
      ['baisseConsommationPoidsLourdsThermiques'],
      ['baisseConsommationPoidsLourdsElectriques'],
      ['hausseIncorporationBiocarburants'],
    ])('refuse %s hors de 0 à 1, avec un exemple', (parameter) => {
      const [issue] = enteredIssues({ [parameter]: '1.5' })
      expect(issue).toMatchObject({ code: 'out_of_range', parameter: `parameters.projection.${parameter}` })
      expect(issue?.message).toContain('par exemple')
    })
  })

  it('annonce l’année d’horizon dans la projection, en texte : "2026" pour anneeHorizon: 2026', () => {
    const result = projectionOf({ projection: { evolutionPopulation: '0', anneeHorizon: 2026 } })
    expect(result.projection?.horizonYear).toBe('2026')
  })

  it('ne change ni la réduction ni les étapes des leviers', () => {
    const without = projectionOf(ALL_FREIGHT_LEVERS)
    const withHorizon = projectionOf({
      ...ALL_FREIGHT_LEVERS,
      projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 },
    })
    expect([withHorizon.reduction, withHorizon.steps]).toEqual([without.reduction, without.steps])
  })

  it('projette sans levier : 67,87 × 1,05 devient 61,3 avec la consommation et les biocarburants, soit 6,57 évitées', () => {
    const result = projectionOf({ projection: { evolutionPopulation: '0.05', anneeHorizon: 2030 } })
    expect(result.projection).toMatchObject({ projectedEmissions: '61.3', netReduction: '6.57' })
  })

  it('annonce les consommations et le ratio parmi les hypothèses appliquées', () => {
    const result = projectionOf({ projection: { evolutionPopulation: '0', anneeHorizon: 2030 } })
    expect([
      result.appliedAssumptions['thermalConsumptionRatio']?.value,
      result.appliedAssumptions['electricConsumptionRatio']?.value,
    ]).toEqual(['0.9', '0.9'])
  })

  it('annonce le ratio du facteur thermique dû aux biocarburants : 1 − (0,15 − 0,1) = 0,95', () => {
    const result = projectionOf({ projection: { evolutionPopulation: '0', anneeHorizon: 2030 } })
    const assumption = result.appliedAssumptions['biofuelEmissionFactorRatio']
    expect(assumption?.value).toBe('0.95')
    expect(assumption?.source).toContain('10 %')
    expect(assumption?.source).toContain('15 %')
  })

  it('remplace la limite de la population seule par celle de la population et de la consommation', () => {
    const limits = projectionOf({ projection: { evolutionPopulation: '0', anneeHorizon: 2030 } }).limits.map(
      ({ limit }) => limit,
    )
    expect(limits).toContain(CONSUMPTION_LIMIT)
    expect(limits).not.toContain('Projection limitée à la population')
  })

  it('refuse l’année d’horizon seule : l’évolution de la population est requise', () => {
    expect(
      combineFreight(freightScenario({ projection: { anneeHorizon: 2030 } })).match(
        () => [],
        (error) => (error.kind === 'invalid_request' ? error.issues : []),
      ),
    ).toMatchObject([{ code: 'required', parameter: 'parameters.projection.evolutionPopulation' }])
  })

  it.each([['2022'], ['2051'], ['2030.5'], ['bientôt']])('refuse l’année d’horizon %s, avec un message qui donne un exemple', (year) => {
    const [issue] = combineFreight(
      freightScenario({ projection: { evolutionPopulation: '0', anneeHorizon: year } }),
    ).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
    expect(issue).toMatchObject({ parameter: 'parameters.projection.anneeHorizon' })
    expect(issue?.message).toContain('par exemple 2030')
  })

  it('accepte l’année d’horizon en texte : "2030"', () => {
    const result = projectionOf({ projection: { evolutionPopulation: '0', anneeHorizon: '2030' } })
    expect(result.projection?.projectedEmissions).toBe('58.38')
  })

  it('interpole une année intermédiaire : 2026 donne un ratio de 0,957143 : 30 − 3 × 3 ÷ 7', () => {
    const result = projectionOf({ projection: { evolutionPopulation: '0', anneeHorizon: 2026 } })
    expect([
      result.appliedAssumptions['thermalConsumptionRatio']?.value,
      result.appliedAssumptions['electricConsumptionRatio']?.value,
    ]).toEqual(['0.957143', '0.957143'])
  })

  it('refuse quand le jeu de trajectoires manque', () => {
    const withoutTrajectories = createCombiner(
      createTemporaryCsvDataSource({ 'transport-marchandises/regions': FREIGHT_REGIONS }),
    )
    expect(
      withoutTrajectories(freightScenario({ projection: { evolutionPopulation: '0', anneeHorizon: 2030 } }))._unsafeUnwrapErr(),
    ).toMatchObject({ kind: 'invalid_dataset', reason: 'unknown_dataset' })
  })
})

describe('createCombiner, scenario_marchandises, décarbonation de l’électricité saisie', () => {
  const ELECTRICITY_LIMIT =
    'Projection limitée à la population, à la consommation des poids lourds, aux biocarburants et au mix électrique saisi'
  const DECARBONATION_PARAMETER = 'parameters.projection.decarbonationElectricite'
  const HALF = '0.5'

  function projectionOf(parameters: object) {
    return combineFreight(freightScenario(parameters))._unsafeUnwrap()
  }

  function issuesOf(parameters: object) {
    return combineFreight(freightScenario(parameters)).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
  }

  function withMix({ anneeHorizon, decarbonationElectricite = HALF }: { anneeHorizon: number; decarbonationElectricite?: string | number }) {
    return { evolutionPopulation: '0', anneeHorizon, decarbonationElectricite }
  }

  it('applique 1 − 50 % au facteur électrique : 37,09 devient 32,6 tCO2e projetées et 35,27 évitées', () => {
    const result = projectionOf({
      ...ALL_FREIGHT_LEVERS,
      projection: { ...withMix({ anneeHorizon: 2030 }), evolutionPopulation: '0.05' },
    })
    expect({ ...result.projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '1.05',
      projectedEmissions: '32.6',
      netReduction: '35.27',
    })
  })

  it('projette sans levier : facteur électrique 0,0314758 × 0,9 × 0,5, soit 54,84 tCO2e et 13,03 évitées', () => {
    const result = projectionOf({ projection: withMix({ anneeHorizon: 2030 }) })
    expect(result.projection).toMatchObject({ projectedEmissions: '54.84', netReduction: '13.03' })
  })

  it('applique la valeur saisie à l’année d’horizon, sans interpolation : 0,5 en 2032', () => {
    const result = projectionOf({ projection: withMix({ anneeHorizon: 2032 }) })
    expect(result.appliedAssumptions['electricityDecarbonation']?.value).toBe('0.5')
  })

  it('annonce la valeur saisie et sa source parmi les hypothèses appliquées', () => {
    const assumption = projectionOf({ projection: withMix({ anneeHorizon: 2030 }) }).appliedAssumptions[
      'electricityDecarbonation'
    ]
    expect(assumption?.source).toContain('saisie')
    expect(assumption?.source).toContain('CITEPA')
  })

  it('remplace la limite de la consommation par celle du mix électrique saisi', () => {
    const limits = projectionOf({ projection: withMix({ anneeHorizon: 2030 }) }).limits.map(({ limit }) => limit)
    expect(limits).toContain(ELECTRICITY_LIMIT)
    expect(limits).not.toContain('Projection limitée à la population, à la consommation des poids lourds et aux biocarburants')
  })

  it('ne change ni la réduction ni les étapes des leviers', () => {
    const without = projectionOf(ALL_FREIGHT_LEVERS)
    const withMixed = projectionOf({ ...ALL_FREIGHT_LEVERS, projection: withMix({ anneeHorizon: 2030 }) })
    expect([withMixed.reduction, withMixed.steps]).toEqual([without.reduction, without.steps])
  })

  it('exige l’année d’horizon avec la décarbonation saisie', () => {
    const [issue] = issuesOf({ projection: { evolutionPopulation: '0', decarbonationElectricite: HALF } })
    expect(issue).toMatchObject({ code: 'required', parameter: 'parameters.projection.anneeHorizon' })
  })

  it('refuse un texte qui n’est pas un nombre, avec un exemple', () => {
    const [issue] = issuesOf({ projection: withMix({ anneeHorizon: 2030, decarbonationElectricite: 'beaucoup' }) })
    expect(issue).toMatchObject({ code: 'not_a_decimal', parameter: DECARBONATION_PARAMETER })
    expect(issue?.message).toContain('par exemple')
  })

  it.each([['1.2'], ['-0.1']])('refuse la part %s, avec un exemple', (share) => {
    const [issue] = issuesOf({ projection: withMix({ anneeHorizon: 2030, decarbonationElectricite: share }) })
    expect(issue).toMatchObject({ code: 'out_of_range', parameter: DECARBONATION_PARAMETER })
    expect(issue?.message).toContain('par exemple 0.25 pour 25 %')
  })

  it('accepte les parts en nombre : 0.5', () => {
    const result = projectionOf({ projection: withMix({ anneeHorizon: 2030, decarbonationElectricite: 0.5 }) })
    expect(result.appliedAssumptions['electricityDecarbonation']?.value).toBe('0.5')
  })
})

const PASSENGER_REGIONS: DatasetFixture = {
  keyColumn: 'code_region',
  level: 'region',
  rows: [
    {
      code_region: '84',
      car_weekly_passenger_km: '1000000',
      public_transport_weekly_passenger_km: '500000',
      car_emission_factor_kg_per_km: '0.14',
      bus_emission_factor_kg_per_km: '0.8',
      car_fleet_unclassified_share: '0',
      bus_fleet_unclassified_share: '0',
      car_fleet_classified: '100',
      bus_fleet_classified: '100',
      car_thermal_emission_factor_kg_per_km: '0.15',
      bus_thermal_emission_factor_kg_per_km: '0.85',
      car_thermal_fleet_share: '0.9',
      bus_thermal_fleet_share: '0.9',
      bus_thermal_gas_emission_share: '0',
    },
  ],
}

function constantTrajectory(series: string, value: string) {
  return ['2023', '2030'].map((year) => ({ trajectory_id: `${series}:${year}`, series, year, value }))
}

const passengerDataSource = createTemporaryCsvDataSource({
  'territoires/communes': {
    keyColumn: 'code_commune',
    rows: [{ code_commune: '01001', code_epci: '', code_departement: '01', code_region: '84' }],
  },
  'transport-personnes/regions': PASSENGER_REGIONS,
  'snbc3-hypotheses-nationales/trajectories': {
    keyColumn: 'trajectory_id',
    rows: [
      ...constantTrajectory('vp_thermal_kwh_per_100km', '50'),
      ...constantTrajectory('vp_electric_kwh_per_100km', '20'),
      ...constantTrajectory('biofuel_gasoline_share', '0.1'),
    ],
  },
  'snbc3-poids-lourds/trajectories': {
    keyColumn: 'trajectory_id',
    rows: [
      ...constantTrajectory('consumption_diesel', '30'),
      ...constantTrajectory('consumption_electric', '100'),
      ...constantTrajectory('consumption_gas', '40'),
      ...constantTrajectory('biofuel_incorporation_diesel', '0.1'),
    ],
  },
})
const combinePassengers = createCombiner(passengerDataSource)
const estimatePassengers = createEstimator(passengerDataSource)

const SOBRIETE_DEPLACEMENTS = { fractionReductionDistanceDomicileTravail: '0.1' }
const PASSENGER_REPORT_MODAL = {
  fractionVoitureVersTransportsCollectifs: '0.1',
  fractionVoitureVersModesActifs: '0.05',
  fractionTransportsCollectifsVersModesActifs: '0.2',
}
const PASSENGER_EFFICACITE = {
  fractionApplicationEcoconduiteVoiture: '1',
  fractionApplicationEcoconduiteBus: '0',
  augmentationOccupationVoiture: '0',
  augmentationOccupationBus: '0.25',
}
const PASSENGER_ELECTRIFICATION = { fractionElectrificationVoiture: '0.5', fractionElectrificationBus: '0.4' }

const ALL_PASSENGER_LEVERS = {
  fractionFerroviaireTransportsCollectifs: '0.25',
  sobrieteDeplacements: SOBRIETE_DEPLACEMENTS,
  reportModal: PASSENGER_REPORT_MODAL,
  efficacite: PASSENGER_EFFICACITE,
  electrification: PASSENGER_ELECTRIFICATION,
}

function passengerScenario(parameters: object, territory: { level: string; code: string } = REGION) {
  return { id: 'scenario_personnes', territory, parameters }
}

describe('createCombiner, scenario_personnes', () => {
  it('enchaîne les quatre leviers : 6 878,8 − 2 556,2 = 4 322,6 tCO2e évitées', () => {
    const result = combinePassengers(passengerScenario(ALL_PASSENGER_LEVERS))._unsafeUnwrap()
    expect({
      baselineEmissions: result.baselineEmissions,
      reduction: result.reduction,
      steps: result.steps,
    }).toEqual({
      baselineEmissions: '6878.8',
      reduction: '4322.6',
      steps: [
        { lever: 'transport_personnes_sobriete_deplacements', reduction: '687.88', cumulativeReduction: '687.88' },
        { lever: 'transport_personnes_report_modal', reduction: '703.89', cumulativeReduction: '1391.77' },
        { lever: 'transport_personnes_efficacite', reduction: '680.43', cumulativeReduction: '2072.2' },
        { lever: 'transport_personnes_electrification', reduction: '2250.4', cumulativeReduction: '4322.6' },
      ],
    })
  })

  it('donne pour premier levier celui du levier seul, et moins que la somme des quatre leviers seuls', () => {
    const alone = [
      estimatePassengers({
        id: 'transport_personnes_sobriete_deplacements',
        territory: REGION,
        parameters: { ...SOBRIETE_DEPLACEMENTS, fractionFerroviaireTransportsCollectifs: '0.25' },
      }),
      estimatePassengers({
        id: 'transport_personnes_report_modal',
        territory: REGION,
        parameters: { ...PASSENGER_REPORT_MODAL, fractionFerroviaireTransportsCollectifs: '0.25' },
      }),
      estimatePassengers({
        id: 'transport_personnes_efficacite',
        territory: REGION,
        parameters: { ...PASSENGER_EFFICACITE, fractionFerroviaireTransportsCollectifs: '0.25' },
      }),
      estimatePassengers({
        id: 'transport_personnes_electrification',
        territory: REGION,
        parameters: { ...PASSENGER_ELECTRIFICATION, fractionFerroviaireTransportsCollectifs: '0.25' },
      }),
    ].map((result) => result._unsafeUnwrap().reduction)
    expect(alone).toEqual(['687.88', '782.1', '834.24', '3240.43'])
  })

  it('laisse inactif un levier dont le bloc est absent', () => {
    const result = combinePassengers(
      passengerScenario({ fractionFerroviaireTransportsCollectifs: '0.25', sobrieteDeplacements: SOBRIETE_DEPLACEMENTS }),
    )._unsafeUnwrap()
    expect([result.reduction, result.steps.map(({ lever }) => lever)]).toEqual([
      '687.88',
      ['transport_personnes_sobriete_deplacements'],
    ])
  })

  it('renvoie une réduction nulle sans aucun bloc, avec la part ferroviaire par défaut de 24 % : 6 895,63 tCO2e au départ', () => {
    expect(combinePassengers(passengerScenario({}))._unsafeUnwrap()).toMatchObject({
      baselineEmissions: '6895.63',
      reduction: '0',
      steps: [],
    })
  })

  it('prend la part ferroviaire par défaut hors Île-de-France : 24 %', () => {
    const result = combinePassengers(passengerScenario({ sobrieteDeplacements: SOBRIETE_DEPLACEMENTS }))._unsafeUnwrap()
    expect(result.appliedAssumptions['railShare']?.value).toBe('0.24')
  })

  it('n’annonce pas de part ferroviaire quand elle est saisie', () => {
    const result = combinePassengers(passengerScenario(ALL_PASSENGER_LEVERS))._unsafeUnwrap()
    expect(Object.keys(result.appliedAssumptions)).not.toContain('railShare')
  })

  it('annonce le potentiel d’écoconduite avec l’efficacité et le plafond avec l’électrification', () => {
    const efficacite = combinePassengers(
      passengerScenario({ efficacite: PASSENGER_EFFICACITE }),
    )._unsafeUnwrap()
    const capped = combinePassengers(
      passengerScenario({ electrification: { fractionElectrificationVoiture: '1', fractionElectrificationBus: '0.4' } }),
    )._unsafeUnwrap()
    expect(efficacite.appliedAssumptions['ecodrivingPotential']?.value).toBe('0.1')
    expect(capped.appliedAssumptions['fractionElectrificationVoiture']?.value).toBe('0.9')
  })

  it('n’annonce ni potentiel d’écoconduite ni plafond sans ces blocs', () => {
    const result = combinePassengers(passengerScenario({ sobrieteDeplacements: SOBRIETE_DEPLACEMENTS }))._unsafeUnwrap()
    expect(Object.keys(result.appliedAssumptions)).not.toContain('ecodrivingPotential')
  })

  it('annonce le statut le plus faible et le jeu de données du territoire', () => {
    const result = combinePassengers(passengerScenario(ALL_PASSENGER_LEVERS))._unsafeUnwrap()
    expect(result.status).toBe('workaround')
    expect(result.datasets.map(({ dataset }) => dataset)).toEqual(['transport-personnes/regions'])
  })

  it('annonce les limites communes une seule fois et l’absence de projection', () => {
    const limits = combinePassengers(passengerScenario(ALL_PASSENGER_LEVERS))._unsafeUnwrap().limits
    const labels = limits.map(({ limit }) => limit)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels).toContain('Hexagone et moins de 100 km')
    expect(labels).toContain('Deux-roues motorisés')
    expect(labels).toContain('Estimation sur la base des données du territoire à date, sans projection dans le temps')
  })

  it('donne la définition complète des limites communes, pas celle qui renvoie à l’efficacité', () => {
    const limits = combinePassengers(
      passengerScenario({ sobrieteDeplacements: SOBRIETE_DEPLACEMENTS }),
    )._unsafeUnwrap().limits
    const hexagone = limits.find(({ limit }) => limit === 'Hexagone et moins de 100 km')
    expect(hexagone?.effect).not.toContain('mêmes limites que le levier d')
  })

  it('refuse un territoire inconnu', () => {
    expect(
      combinePassengers(passengerScenario(ALL_PASSENGER_LEVERS, { level: 'region', code: '99' })),
    ).toSatisfy((result: { isErr: () => boolean }) => result.isErr())
  })

  it('refuse un report modal de plus de 100 % avec un message qui donne un exemple', () => {
    const [issue] = combinePassengers(
      passengerScenario({
        reportModal: {
          ...PASSENGER_REPORT_MODAL,
          fractionVoitureVersTransportsCollectifs: '0.7',
          fractionVoitureVersModesActifs: '0.5',
        },
      }),
    ).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
    expect(issue).toMatchObject({
      parameter: 'parameters.reportModal.fractionVoitureVersModesActifs',
    })
  })

  it('refuse la part ferroviaire dans un bloc : elle se saisit une fois pour le scénario', () => {
    const [issue] = combinePassengers(
      passengerScenario({
        sobrieteDeplacements: { ...SOBRIETE_DEPLACEMENTS, fractionFerroviaireTransportsCollectifs: '0.3' },
      }),
    ).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
    expect(issue).toMatchObject({
      code: 'unknown_parameter',
      parameter: 'parameters.sobrieteDeplacements.fractionFerroviaireTransportsCollectifs',
    })
  })

  it('renvoie un résultat gelé', () => {
    const result = combinePassengers(passengerScenario(ALL_PASSENGER_LEVERS))._unsafeUnwrap()
    expect([Object.isFrozen(result), Object.isFrozen(result.steps)]).toEqual([true, true])
  })
})

describe('createCombiner, scenario_personnes, projection de la population', () => {
  const PROJECTION_LIMIT = 'Projection limitée à la population et aux évolutions saisies'
  const NO_PROJECTION_LIMIT =
    'Estimation sur la base des données du territoire à date, sans projection dans le temps'

  function projectionOf(projection: object, levers: object = ALL_PASSENGER_LEVERS) {
    return combinePassengers(passengerScenario({ ...levers, projection }))._unsafeUnwrap()
  }

  it('applique l’évolution de la population après les leviers : +5 % donnent 2 684,01 tCO2e projetées et 4 194,79 évitées', () => {
    expect({ ...projectionOf({ evolutionPopulation: '0.05', anneeHorizon: 2030 }).projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '1.05',
      projectedEmissions: '2684.01',
      netReduction: '4194.79',
    })
  })

  it('projette une baisse de la population : −10 % donnent 2 300,58 tCO2e projetées', () => {
    expect({ ...projectionOf({ evolutionPopulation: '-0.1', anneeHorizon: 2030 }).projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '0.9',
      projectedEmissions: '2300.58',
      netReduction: '4578.22',
    })
  })

  it('projette l’état de départ sans levier : 6 878,8 × 1,05 = 7 222,73 tCO2e', () => {
    const result = projectionOf({ evolutionPopulation: '0.05', anneeHorizon: 2030 }, { fractionFerroviaireTransportsCollectifs: '0.25' })
    expect([result.reduction, { ...result.projection, steps: undefined }]).toEqual([
      '0',
      { horizonYear: '2030', populationFactor: '1.05', projectedEmissions: '7222.73', netReduction: '-343.94' },
    ])
  })

  it('ne change ni la réduction ni les étapes des leviers', () => {
    const without = combinePassengers(passengerScenario(ALL_PASSENGER_LEVERS))._unsafeUnwrap()
    const withProjection = projectionOf({ evolutionPopulation: '0.05', anneeHorizon: 2030 })
    expect([withProjection.reduction, withProjection.steps]).toEqual([without.reduction, without.steps])
  })

  it('annonce la limite de la projection à la place de l’absence de projection', () => {
    const labels = projectionOf({ evolutionPopulation: '0.05', anneeHorizon: 2030 }).limits.map(({ limit }) => limit)
    expect(labels).toContain(PROJECTION_LIMIT)
    expect(labels).not.toContain(NO_PROJECTION_LIMIT)
  })

  it('annonce la valeur saisie et sa source parmi les hypothèses appliquées', () => {
    const assumption = projectionOf({ evolutionPopulation: '0.05', anneeHorizon: 2030 }).appliedAssumptions['populationEvolution']
    expect([assumption?.value, assumption?.source.includes('saisie')]).toEqual(['0.05', true])
  })

  it('refuse une baisse de plus de 100 %, avec un message qui donne des exemples', () => {
    const [issue] = combinePassengers(
      passengerScenario({ projection: { evolutionPopulation: '-1.5', anneeHorizon: 2030 } }),
    ).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
    expect(issue).toMatchObject({ code: 'out_of_range', parameter: 'parameters.projection.evolutionPopulation' })
    expect(issue?.message).toContain('par exemple 0.05')
  })
})

