import { omit } from 'es-toolkit'
import { describe, expect, it } from 'vitest'
import { toBig } from './domain/big-number.ts'
import type { CombinationRequestInput } from './estimator/combine.ts'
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
        projection: { evolutionPopulation: '0.04', anneeHorizon: 2030 },
      },
    })._unsafeUnwrap()
    expect({ ...result.projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '1.04',
      projectedEmissions: '643215.46',
      netReduction: '171434.64',
    })
  })

  it('détaille la projection comme la figure 8-6 : une seule étape, la population, égale à l’écart entre les émissions après les leviers et les émissions projetées', () => {
    const result = combine({
      id: 'scenario_dechets',
      territory: TERRITORY,
      parameters: { modeDeTraitement: MODE_DE_TRAITEMENT, projection: { evolutionPopulation: '0.04', anneeHorizon: 2030 } },
    })._unsafeUnwrap()
    const afterLevers = toBig(result.baselineEmissions ?? '').minus(result.reduction)
    const expected = afterLevers.minus(result.projection?.projectedEmissions ?? '')
    const steps = result.projection?.steps ?? []
    expect(steps.map(({ evolution }) => evolution)).toEqual(['population'])
    expect(toBig(steps[0]?.reduction ?? '').minus(expected).abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })
})

describe('createDefaultCombiner, scenario_marchandises', () => {
  const PARAMETERS = {
    sobrieteLogistique: { fractionReductionTransportRoutier: '0.1' },
    reportModal: { fractionRouteVersFerroviaire: '0.1', fractionRouteVersFluvial: '0.05' },
    efficacite: { fractionApplicationEcoconduite: '0.5', augmentationTauxChargement: '0.2' },
    electrification: { fractionParcElectrifieSupplementaire: '0.2' },
  }

  it('enchaîne les quatre leviers sur les données livrées, région 84', () => {
    const result = combine({ id: 'scenario_marchandises', territory: TERRITORY, parameters: PARAMETERS })._unsafeUnwrap()
    expect({
      reduction: result.reduction,
      baselineEmissions: result.baselineEmissions,
      steps: result.steps.map(({ reduction, cumulativeReduction }) => [reduction, cumulativeReduction]),
    }).toEqual({
      reduction: '1785686.09',
      baselineEmissions: '3864101.72',
      steps: [
        ['386410.17', '386410.17'],
        ['368397.45', '754807.63'],
        ['700123.07', '1454930.69'],
        ['330755.39', '1785686.09'],
      ],
    })
  })

  it('donne pour premier levier celui du levier seul, et moins que la somme des quatre leviers seuls', () => {
    const alone = [
      estimate({ id: 'transport_marchandises_sobriete_logistique', territory: TERRITORY, parameters: PARAMETERS.sobrieteLogistique }),
      estimate({ id: 'transport_marchandises_report_modal', territory: TERRITORY, parameters: PARAMETERS.reportModal }),
      estimate({ id: 'transport_marchandises_efficacite', territory: TERRITORY, parameters: PARAMETERS.efficacite }),
      estimate({ id: 'transport_marchandises_electrification', territory: TERRITORY, parameters: PARAMETERS.electrification }),
    ].map((result) => result._unsafeUnwrap().reduction)
    expect(alone).toEqual(['386410.17', '409330.5', '885523.31', '542715.29'])
  })

  it('projette aussi la consommation et les biocarburants en 2030 : 1 778 734,6 tCO2e projetées, ratios 0,843048, 0,980253 et 0,956', () => {
    const result = combine({
      id: 'scenario_marchandises',
      territory: TERRITORY,
      parameters: { ...PARAMETERS, projection: { evolutionPopulation: '0.04', anneeHorizon: 2030 } },
    })._unsafeUnwrap()
    expect({
      projection: { ...result.projection, steps: undefined },
      ratios: [
        result.appliedAssumptions['thermalConsumptionRatio']?.value,
        result.appliedAssumptions['electricConsumptionRatio']?.value,
        result.appliedAssumptions['biofuelEmissionFactorRatio']?.value,
      ],
      datasets: result.datasets.map(({ dataset }) => dataset),
    }).toEqual({
      projection: {
        horizonYear: '2030',
        populationFactor: '1.04',
        projectedEmissions: '1778734.6',
        netReduction: '2085367.12',
      },
      ratios: ['0.843048', '0.980253', '0.956'],
      datasets: ['transport-marchandises/regions', 'snbc3-poids-lourds/trajectories'],
    })
  })

  it('projette l’électricité saisie à 20 % de baisse en 2030 : 1 749 847,27 tCO2e projetées', () => {
    const result = combine({
      id: 'scenario_marchandises',
      territory: TERRITORY,
      parameters: {
        ...PARAMETERS,
        projection: {
          evolutionPopulation: '0.04',
          anneeHorizon: 2030,
          decarbonationElectricite: 0.2,
        },
      },
    })._unsafeUnwrap()
    expect([{ ...result.projection, steps: undefined }, result.appliedAssumptions['electricityDecarbonation']?.value]).toEqual([
      {
        horizonYear: '2030',
        populationFactor: '1.04',
        projectedEmissions: '1749847.27',
        netReduction: '2114254.45',
      },
      '0.2',
    ])
  })

  it('refuse un département : seul le niveau région est calculé', () => {
    expect(
      combine({ id: 'scenario_marchandises', territory: { level: 'departement', code: '69' }, parameters: {} })._unsafeUnwrapErr(),
    ).toMatchObject({ kind: 'level_not_computed' })
  })
})

describe('createDefaultCombiner, scenario_personnes', () => {
  const PARAMETERS = {
    fractionFerroviaireTransportsCollectifs: '0.25',
    sobrieteDeplacements: { fractionReductionDistanceDomicileTravail: '0.1' },
    reportModal: {
      fractionVoitureVersTransportsCollectifs: '0.1',
      fractionVoitureVersModesActifs: '0.05',
      fractionTransportsCollectifsVersModesActifs: '0.2',
    },
    efficacite: {
      fractionApplicationEcoconduiteVoiture: '1',
      fractionApplicationEcoconduiteBus: '0',
      augmentationOccupationVoiture: '0',
      augmentationOccupationBus: '0.25',
    },
    electrification: { fractionElectrificationVoiture: '0.5', fractionElectrificationBus: '0.4' },
  }

  it('enchaîne les quatre leviers sur les données livrées, région 84', () => {
    const result = combine({ id: 'scenario_personnes', territory: TERRITORY, parameters: PARAMETERS })._unsafeUnwrap()
    expect({
      reduction: result.reduction,
      baselineEmissions: result.baselineEmissions,
      steps: result.steps.map(({ reduction, cumulativeReduction }) => [reduction, cumulativeReduction]),
      datasets: result.datasets.map(({ dataset }) => dataset),
    }).toEqual({
      reduction: '1094728.73',
      baselineEmissions: '1762346.74',
      steps: [
        ['176234.67', '176234.67'],
        ['163241.4', '339476.07'],
        ['155681.85', '495157.93'],
        ['599570.8', '1094728.73'],
      ],
      datasets: ['transport-personnes/regions'],
    })
  })

  it('donne pour premier levier celui du levier seul, et moins que la somme des quatre leviers seuls', () => {
    const levers: readonly { id: string; parameters: object }[] = [
      { id: 'transport_personnes_sobriete_deplacements', parameters: PARAMETERS.sobrieteDeplacements },
      { id: 'transport_personnes_report_modal', parameters: PARAMETERS.reportModal },
      { id: 'transport_personnes_efficacite', parameters: PARAMETERS.efficacite },
      { id: 'transport_personnes_electrification', parameters: PARAMETERS.electrification },
    ]
    const alone = levers.map(
      ({ id, parameters }) =>
        estimate({
          id,
          territory: TERRITORY,
          parameters: { ...parameters, fractionFerroviaireTransportsCollectifs: '0.25' },
        })._unsafeUnwrap().reduction,
    )
    expect(alone).toEqual(['176234.67', '181379.33', '185199.97', '844151.97'])
  })

  it('projette la population sur les données livrées : +4 % donnent 609 667,14 tCO2e en région 84, avec la consommation et les biocarburants de la SNBC3', () => {
    const result = combine({
      id: 'scenario_personnes',
      territory: TERRITORY,
      parameters: { ...PARAMETERS, projection: { evolutionPopulation: '0.04', anneeHorizon: 2030 } },
    })._unsafeUnwrap()
    expect({ ...result.projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '1.04',
      projectedEmissions: '609667.14',
      netReduction: '1152679.6',
    })
  })

  it('calcule aussi un département : Rhône, 372 155,13 tCO2e au départ', () => {
    const result = combine({
      id: 'scenario_personnes',
      territory: { level: 'departement', code: '69' },
      parameters: PARAMETERS,
    })._unsafeUnwrap()
    expect([result.baselineEmissions, result.reduction, result.datasets.map(({ dataset }) => dataset)]).toEqual([
      '372155.13',
      '232043.81',
      ['transport-personnes/departements'],
    ])
  })
})

describe('createDefaultCombiner, scenario_personnes, évolutions saisies', () => {
  const ELECTRICITY = 0.26
  const PARAMETERS = {
    fractionFerroviaireTransportsCollectifs: '0',
    sobrieteDeplacements: { fractionReductionDistanceDomicileTravail: '0.1' },
  }
  const ALL_LOCAL = { residentsSurPlace: 1, residentsHorsTerritoire: 0, frontaliers: 0 }
  const ALL_OUTGOING = { residentsSurPlace: 0, residentsHorsTerritoire: 1, frontaliers: 0 }
  const ALL_INCOMING = { residentsSurPlace: 0, residentsHorsTerritoire: 0, frontaliers: 1 }

  function projected(projection: object) {
    return combine({
      id: 'scenario_personnes',
      territory: TERRITORY,
      parameters: { ...PARAMETERS, projection: { evolutionPopulation: 0, anneeHorizon: 2030, ...projection } },
    })
  }

  const NEUTRAL = { baisseConsommationVoiture: 0, baisseConsommationTransportsCollectifs: 0, baisseFacteurBiocarburants: 0 }

  function emissionsOf(projection: object) {
    return toBig(projected({ ...NEUTRAL, ...projection })._unsafeUnwrap().projection?.projectedEmissions ?? '')
  }

  function emissionsWithDefaults(projection: object) {
    return toBig(projected(projection)._unsafeUnwrap().projection?.projectedEmissions ?? '')
  }

  function issuesOf(projection: object) {
    return projected(projection).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
  }

  const WITHOUT_EVOLUTION = emissionsOf({})

  function expectRatio({ projection, ratio }: { projection: object; ratio: string }) {
    expect(emissionsOf(projection).minus(WITHOUT_EVOLUTION.times(ratio)).abs().isLessThanOrEqualTo('0.02')).toBe(true)
  }

  it('applique l’emploi aux seuls non-résidents qui travaillent sur place : +10 % d’emplois multiplient les émissions par 1,1', () => {
    expectRatio({
      projection: { evolutionEmplois: 0.1, repartitionFluxDomicileTravail: ALL_INCOMING },
      ratio: '1.1',
    })
  })

  it('ne répercute pas l’emploi sur les résidents qui travaillent à l’extérieur : le facteur reste 1', () => {
    expectRatio({
      projection: { evolutionEmplois: 0.1, repartitionFluxDomicileTravail: ALL_OUTGOING },
      ratio: '1',
    })
  })

  it('additionne population et emploi pour les résidents sur place, comme le tableur : 1 + 0,1 + 0,2 = 1,3', () => {
    expectRatio({
      projection: { evolutionPopulation: 0.1, anneeHorizon: 2030, evolutionEmplois: 0.2, repartitionFluxDomicileTravail: ALL_LOCAL },
      ratio: '1.3',
    })
  })

  it('prend par défaut l’évolution de l’emploi égale à celle de la population (doc 8.2.3) : frontaliers à +10 %', () => {
    expectRatio({
      projection: { evolutionPopulation: 0.1, anneeHorizon: 2030, repartitionFluxDomicileTravail: ALL_INCOMING },
      ratio: '1.1',
    })
  })

  it('baisse de 10 % la consommation de la voiture et des transports collectifs : les émissions sont multipliées par 0,9', () => {
    expectRatio({
      projection: { baisseConsommationVoiture: 0.1, baisseConsommationTransportsCollectifs: 0.1, baisseFacteurBiocarburants: 0 },
      ratio: '0.9',
    })
  })

  it('baisse le facteur thermique des biocarburants : moins d’émissions, mais pas plus de 20 %', () => {
    const emissions = emissionsOf({ baisseFacteurBiocarburants: 0.2 })
    expect(emissions.isLessThan(WITHOUT_EVOLUTION)).toBe(true)
    expect(emissions.isGreaterThanOrEqualTo(WITHOUT_EVOLUTION.times('0.8'))).toBe(true)
  })

  it('décarbone l’électricité de 2032 : moins d’émissions sans dépasser la part électrique du parc', () => {
    const emissions = emissionsOf({ anneeHorizon: 2032, decarbonationElectricite: ELECTRICITY })
    expect(emissions.isLessThanOrEqualTo(WITHOUT_EVOLUTION)).toBe(true)
  })

  it('lit par défaut la consommation et les biocarburants de la SNBC3 : en 2030, moins d’émissions que sans évolution', () => {
    expect(emissionsWithDefaults({}).isLessThan(WITHOUT_EVOLUTION)).toBe(true)
  })

  it('remplace les valeurs par défaut par les valeurs saisies : trois entrées nulles redonnent le résultat sans évolution', () => {
    expect(emissionsWithDefaults(NEUTRAL).toFixed(2)).toBe(WITHOUT_EVOLUTION.toFixed(2))
  })

  it('annonce l’origine SNBC3 des valeurs par défaut parmi les hypothèses', () => {
    const { appliedAssumptions } = projected({})._unsafeUnwrap()
    expect(
      ['carConsumptionReduction', 'publicTransportConsumptionReduction', 'biofuelFactorReduction'].map((key) =>
        appliedAssumptions[key]?.source.includes('run 3'),
      ),
    ).toEqual([true, true, true])
  })

  it('annonce l’année d’horizon, les hypothèses saisies et la limite des évolutions saisies', () => {
    const result = projected({
      anneeHorizon: 2032,
      decarbonationElectricite: ELECTRICITY,
      baisseConsommationVoiture: 0.05,
      baisseConsommationTransportsCollectifs: 0.05,
      baisseFacteurBiocarburants: 0.1,
      evolutionEmplois: 0.02,
      repartitionFluxDomicileTravail: { residentsSurPlace: 0.4, residentsHorsTerritoire: 0.4, frontaliers: 0.2 },
    })._unsafeUnwrap()
    expect(result.projection?.horizonYear).toBe('2032')
    expect(Object.keys(result.appliedAssumptions)).toEqual(
      expect.arrayContaining([
        'employmentEvolution',
        'carConsumptionReduction',
        'publicTransportConsumptionReduction',
        'electricityDecarbonation',
        'biofuelFactorReduction',
      ]),
    )
    expect(result.limits.map(({ limit }) => limit)).toContain('Projection limitée à la population et aux évolutions saisies')
  })

  it('ne change pas la réduction des leviers', () => {
    const without = projected({})._unsafeUnwrap()
    const withEvolution = projected({ baisseConsommationVoiture: 0.1 })._unsafeUnwrap()
    expect(withEvolution.reduction).toBe(without.reduction)
  })

  it('exige la répartition des flux avec l’emploi', () => {
    expect(issuesOf({ evolutionEmplois: 0.1 })).toMatchObject([
      { code: 'invalid_combination', parameter: 'parameters.projection.evolutionEmplois' },
    ])
  })

  it('accepte la répartition des flux sans emploi saisi', () => {
    expect(issuesOf({ repartitionFluxDomicileTravail: ALL_LOCAL })).toEqual([])
  })

  it('refuse une répartition des flux dont la somme n’est pas 1, avec un exemple', () => {
    const [issue] = issuesOf({
      evolutionEmplois: 0.1,
      repartitionFluxDomicileTravail: { residentsSurPlace: 0.5, residentsHorsTerritoire: 0.4, frontaliers: 0.2 },
    })
    expect(issue).toMatchObject({ code: 'invalid_combination' })
    expect(issue?.message).toContain('par exemple')
  })

  it('exige anneeHorizon dans le bloc de projection', () => {
    expect(issuesOf({ anneeHorizon: undefined })).toMatchObject([
      { code: 'required', parameter: 'parameters.projection.anneeHorizon' },
    ])
  })

  it.each([['baisseConsommationVoiture'], ['baisseConsommationTransportsCollectifs'], ['baisseFacteurBiocarburants']])(
    'refuse %s, paramètre d’évolution nationale fixé par la méthode',
    (parameter) => {
      expect(issuesOf({ [parameter]: 0.1 })).toMatchObject([
        { code: 'unknown_parameter', parameter: `parameters.projection.${parameter}` },
      ])
    },
  )
})

describe('createDefaultCombiner, scenario_agriculture', () => {
  const FERTILISATION = { fractionReductionAzote: '0.1' }
  const ELEVAGE = {
    animaux: {
      vachesLaitieres: {
        fractionReductionEffectif: '0.1',
        partsCiblesEffluents: { liquide: '0.5', solide: '0.3', paturage: '0.2', methanisation: '0' },
      },
    },
  }
  const BATIMENTS = {
    fractionReductionElectricite: '0.1',
    fractionReductionGazNaturel: '0.1',
    fractionReductionProduitsPetroliers: '0.1',
    fractionReductionChaleur: '0.1',
  }

  function alone() {
    return [
      estimate({ id: 'fertilisation_azotee', territory: TERRITORY, parameters: FERTILISATION }),
      estimate({ id: 'elevage_durable', territory: TERRITORY, parameters: ELEVAGE }),
      estimate({ id: 'batiments_machines_agricoles', territory: TERRITORY, parameters: BATIMENTS }),
    ].map((result) => result._unsafeUnwrap().reduction)
  }

  it('additionne les trois leviers indépendants sur les données livrées, région 84', () => {
    const result = combine({
      id: 'scenario_agriculture',
      territory: TERRITORY,
      parameters: { fertilisationAzotee: FERTILISATION, elevageDurable: ELEVAGE, batimentsMachinesAgricoles: BATIMENTS },
    })._unsafeUnwrap()
    expect(result.steps.map(({ reduction }) => reduction)).toEqual(alone())
    expect(result.steps.map(({ lever }) => lever)).toEqual([
      'fertilisation_azotee',
      'elevage_durable',
      'batiments_machines_agricoles',
    ])
  })

  it('donne comme total la somme des leviers seuls, sans interdépendance', () => {
    const result = combine({
      id: 'scenario_agriculture',
      territory: TERRITORY,
      parameters: { fertilisationAzotee: FERTILISATION, elevageDurable: ELEVAGE, batimentsMachinesAgricoles: BATIMENTS },
    })._unsafeUnwrap()
    const total = alone().reduce((sum, reduction) => sum.plus(reduction), toBig('0'))
    expect(result.reduction).toBe(total.toFixed())
    expect(result).not.toHaveProperty('baselineEmissions')
  })

  it('calcule un EPCI sans l’élevage durable, que le registre ne calcule pas à ce niveau', () => {
    const result = combine({
      id: 'scenario_agriculture',
      territory: { level: 'epci', code: '200000172' },
      parameters: { fertilisationAzotee: FERTILISATION },
    })
    expect(result.isOk() || result._unsafeUnwrapErr().kind === 'unknown_territory').toBe(true)
  })

  it('refuse l’élevage durable à l’EPCI', () => {
    expect(
      combine({
        id: 'scenario_agriculture',
        territory: { level: 'epci', code: '200000172' },
        parameters: { elevageDurable: ELEVAGE },
      })._unsafeUnwrapErr(),
    ).toEqual({ kind: 'level_not_computed', lever: 'elevage_durable', level: 'epci' })
  })

  it('annonce les limites des leviers demandés et l’absence de projection', () => {
    const limits = combine({
      id: 'scenario_agriculture',
      territory: TERRITORY,
      parameters: { fertilisationAzotee: FERTILISATION },
    })._unsafeUnwrap().limits.map(({ limit }) => limit)
    expect(limits).toContain('Estimation sur la base des données du territoire à date, sans projection dans le temps')
  })
})

describe('createDefaultCombiner, scenario_agriculture, sélection génétique', () => {
  const ELEVAGE = {
    animaux: {
      vachesLaitieres: {
        fractionReductionEffectif: '0.1',
        partsCiblesEffluents: { liquide: '0.5', solide: '0.3', paturage: '0.2', methanisation: '0' },
      },
    },
  }

  function selected(selectionGenetique: unknown, parameters: object = { elevageDurable: ELEVAGE }, territory: object = TERRITORY) {
    return combine({
      id: 'scenario_agriculture',
      territory,
      parameters: { ...parameters, projection: { anneeHorizon: 2030, selectionGenetique } },
    })
  }

  it('applique 3 % aux émissions entériques restantes après −10 % de vaches : 4 471 433,77 × 0,03 = 134 143,01 tCO2e, région 84', () => {
    const result = selected('0.03')._unsafeUnwrap()
    expect(result.agricultureEvolution).toMatchObject({
      horizonYear: '2030',
      remainingEntericEmissions: '4471433.77',
      geneticSelectionReduction: '134143.01',
    })
  })

  it('part des effectifs actuels sans levier élevage : 4 618 859,2 × 0,03 = 138 565,78 tCO2e', () => {
    const result = selected('0.03', { fertilisationAzotee: { fractionReductionAzote: '0.1' } })._unsafeUnwrap()
    expect(result.agricultureEvolution?.geneticSelectionReduction).toBe('138565.78')
  })

  it('ne change ni la réduction ni les étapes des leviers', () => {
    const without = combine({ id: 'scenario_agriculture', territory: TERRITORY, parameters: { elevageDurable: ELEVAGE } })._unsafeUnwrap()
    const withSelection = selected('0.03')._unsafeUnwrap()
    expect([withSelection.reduction, withSelection.steps]).toEqual([without.reduction, without.steps])
  })

  it('annonce l’hypothèse et remplace la limite d’absence de projection', () => {
    const result = selected('0.03')._unsafeUnwrap()
    const limits = result.limits.map(({ limit }) => limit)
    expect(Object.keys(result.appliedAssumptions)).toContain('geneticSelection')
    expect(limits).toContain('Évolutions structurelles : SNBC3 par défaut, saisies sinon')
    expect(limits).not.toContain('Estimation sur la base des données du territoire à date, sans projection dans le temps')
  })

  it('renvoie une évolution gelée', () => {
    expect(Object.isFrozen(selected('0.03')._unsafeUnwrap().agricultureEvolution)).toBe(true)
  })

  it('n’annonce pas d’évolution sans bloc projection', () => {
    const result = combine({ id: 'scenario_agriculture', territory: TERRITORY, parameters: { elevageDurable: ELEVAGE } })._unsafeUnwrap()
    expect(result).not.toHaveProperty('agricultureEvolution')
  })

  it('détaille l’évolution comme les barres de la figure 8-2 : mix électrique et gazier, réseaux de chaleur, sélection génétique', () => {
    const result = combine({
      id: 'scenario_agriculture',
      territory: TERRITORY,
      parameters: {
        elevageDurable: ELEVAGE,
        batimentsMachinesAgricoles: { fractionReductionElectricite: '0.1', fractionReductionGazNaturel: '0.1', fractionReductionProduitsPetroliers: '0.1', fractionReductionChaleur: '0.1' },
        projection: { anneeHorizon: 2030, selectionGenetique: '0.03', decarbonationElectricite: '0.2', reductionFacteurChaleur: '0.1' },
      },
    })._unsafeUnwrap()
    const evolution = result.agricultureEvolution
    const mix = toBig(evolution?.electricityDecarbonationReduction ?? '').plus(evolution?.gasDecarbonationReduction ?? '')
    expect(evolution?.steps.map(({ evolution: name }) => name)).toEqual([
      'electricity_gas_mix',
      'heat_networks',
      'genetic_selection',
    ])
    const [mixStep, heatStep, geneticStep] = evolution?.steps ?? []
    expect(toBig(mixStep?.reduction ?? '').minus(mix).abs().isLessThanOrEqualTo('0.01')).toBe(true)
    expect([heatStep?.reduction, geneticStep?.reduction]).toEqual([
      evolution?.heatDecarbonationReduction,
      evolution?.geneticSelectionReduction,
    ])
    const cumulated = toBig(evolution?.totalReduction ?? '').minus(result.reduction)
    expect(toBig(evolution?.steps.at(-1)?.cumulativeReduction ?? '').minus(cumulated).abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })

  it('n’annonce que les évolutions appliquées : sans saisie, le mix gazier de la SNBC3 et la sélection génétique', () => {
    const result = combine({
      id: 'scenario_agriculture',
      territory: TERRITORY,
      parameters: { elevageDurable: ELEVAGE, projection: { anneeHorizon: 2030 } },
    })._unsafeUnwrap()
    expect(result.agricultureEvolution?.steps.map(({ evolution }) => evolution)).toEqual(['electricity_gas_mix', 'genetic_selection'])
  })

  it('calcule un département : Rhône', () => {
    const result = selected('0.05', { elevageDurable: ELEVAGE }, { level: 'departement', code: '69' })._unsafeUnwrap()
    expect(Number(result.agricultureEvolution?.geneticSelectionReduction)).toBeGreaterThan(0)
  })

  it('refuse l’EPCI, où les effectifs ne sont pas disponibles', () => {
    expect(
      selected('0.03', { elevageDurable: ELEVAGE }, { level: 'epci', code: '200000172' })._unsafeUnwrapErr(),
    ).toMatchObject({ kind: 'level_not_computed' })
  })

  it.each([['0.06'], ['1'], ['-0.01'], ['beaucoup']])('refuse une sélection génétique de %s, avec un exemple', (value) => {
    const error = selected(value)._unsafeUnwrapErr()
    expect(error).toMatchObject({ kind: 'invalid_request' })
    const [issue] = error.kind === 'invalid_request' ? error.issues : []
    expect(issue?.parameter).toBe('parameters.projection.selectionGenetique')
    expect(issue?.message).toContain('par exemple')
  })

})

describe('createDefaultCombiner, scenario_agriculture, mix énergétiques saisis', () => {
  const BATIMENTS = {
    fractionReductionElectricite: '0.1',
    fractionReductionGazNaturel: '0.2',
    fractionReductionProduitsPetroliers: '0',
    fractionReductionChaleur: '0.4',
  }
  const ELECTRICITY = 0.26
  const GAS = 0.12

  function evolved(projection: object, parameters: object = { batimentsMachinesAgricoles: BATIMENTS }) {
    return combine({
      id: 'scenario_agriculture',
      territory: TERRITORY,
      parameters: { ...parameters, projection: { anneeHorizon: 2030, ...projection } },
    })
  }

  function issuesOf(projection: object) {
    return evolved(projection).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
  }

  it('applique la décarbonation de l’électricité de 2032, 0,26 interpolé, aux 90 % de consommation restants : 4 831,11 tCO2e, région 84', () => {
    const result = evolved({ anneeHorizon: 2032, decarbonationElectricite: ELECTRICITY })._unsafeUnwrap()
    expect(result.agricultureEvolution).toMatchObject({
      electricityDecarbonationReduction: '4831.11',
      gasDecarbonationReduction: '1154.59',
    })
  })

  it('applique la décarbonation du gaz de 2032, 0,12, aux 80 % de consommation restants : 1 194,4 tCO2e', () => {
    const result = evolved({ anneeHorizon: 2032, decarbonationGaz: GAS })._unsafeUnwrap()
    expect(result.agricultureEvolution?.gasDecarbonationReduction).toBe('1194.4')
  })

  it('applique la réduction du facteur des réseaux de chaleur aux 60 % de chaleur restants : 0,5 × 0,6 des émissions de la chaleur du territoire', () => {
    const allHeat = estimate({
      id: 'batiments_machines_agricoles',
      territory: TERRITORY,
      parameters: {
        fractionReductionElectricite: '0',
        fractionReductionGazNaturel: '0',
        fractionReductionProduitsPetroliers: '0',
        fractionReductionChaleur: '1',
      },
    })._unsafeUnwrap().reduction
    const result = evolved({ reductionFacteurChaleur: 0.5 })._unsafeUnwrap()
    expect(result.agricultureEvolution?.heatDecarbonationReduction).toBe(toBig(allHeat).times('0.3').toFixed(2))
  })

  it('part de la consommation actuelle sans le levier bâtiments : 590 206,45 MWh × 0,0349806 × 0,26 = 5 367,9 tCO2e', () => {
    const result = evolved({ anneeHorizon: 2032, decarbonationElectricite: ELECTRICITY }, { fertilisationAzotee: { fractionReductionAzote: '0.1' } })._unsafeUnwrap()
    expect(result.agricultureEvolution?.electricityDecarbonationReduction).toBe('5367.9')
  })

  it('additionne les évolutions saisies à la réduction des leviers dans totalReduction, et annonce chaque hypothèse', () => {
    const result = evolved({ anneeHorizon: 2032, decarbonationElectricite: ELECTRICITY, decarbonationGaz: GAS })._unsafeUnwrap()
    const { electricityDecarbonationReduction, gasDecarbonationReduction, geneticSelectionReduction, totalReduction } =
      result.agricultureEvolution ?? {}
    expect(totalReduction).toBe(
      toBig(result.reduction)
        .plus(electricityDecarbonationReduction ?? '')
        .plus(gasDecarbonationReduction ?? '')
        .plus(geneticSelectionReduction ?? '')
        .toFixed(2),
    )
    expect(Object.keys(result.appliedAssumptions)).toEqual(expect.arrayContaining(['electricityDecarbonation', 'gasDecarbonation']))
  })

  it('accepte une projection réduite à l’année d’horizon : la SNBC3 donne le mix gazier, 0,08 en 2030 sur 80 % du gaz = 796,27 tCO2e', () => {
    const result = evolved({})._unsafeUnwrap()
    expect(result.agricultureEvolution).toMatchObject({ gasDecarbonationReduction: '796.27', geneticSelectionReduction: '0' })
  })

  it('lit la sélection génétique de la SNBC3 en 2050, 5 % de 4 618 859,2 tCO2e entériques = 230 942,96, région 84', () => {
    const result = evolved({ anneeHorizon: 2050 })._unsafeUnwrap()
    expect(result.agricultureEvolution).toMatchObject({
      remainingEntericEmissions: '4618859.2',
      geneticSelectionReduction: '230942.96',
    })
  })

  it('remplace la sélection génétique de la SNBC3 par la valeur saisie : 0,03 en 2050 donne 138 565,78', () => {
    const result = evolved({ anneeHorizon: 2050, selectionGenetique: 0.03 })._unsafeUnwrap()
    expect(result.agricultureEvolution?.geneticSelectionReduction).toBe('138565.78')
    expect(result.appliedAssumptions['geneticSelection']?.limit).toContain('saisi')
  })

  it('annonce l’origine SNBC3 des valeurs par défaut parmi les hypothèses', () => {
    const { appliedAssumptions } = evolved({})._unsafeUnwrap()
    expect([appliedAssumptions['geneticSelection']?.source, appliedAssumptions['gasDecarbonation']?.source]).toEqual([
      expect.stringContaining('run 3'),
      expect.stringContaining('run 3'),
    ])
  })

  it('annonce que le gaz saisi remplace la valeur de la SNBC3, et que l’électricité et la chaleur n’ont pas de défaut', () => {
    const { appliedAssumptions } = evolved({
      decarbonationElectricite: ELECTRICITY,
      decarbonationGaz: GAS,
      reductionFacteurChaleur: 0.5,
    })._unsafeUnwrap()
    expect([
      appliedAssumptions['gasDecarbonation']?.limit,
      appliedAssumptions['electricityDecarbonation']?.limit,
      appliedAssumptions['heatDecarbonation']?.limit,
    ]).toEqual([
      expect.stringContaining('remplace la valeur par défaut de la SNBC3'),
      expect.stringContaining('CITEPA'),
      expect.stringContaining('levier de décarbonation des réseaux de chaleur'),
    ])
  })

  it('ne calcule pas la sélection génétique par défaut à l’EPCI, faute d’effectifs, mais calcule le gaz', () => {
    const result = combine({
      id: 'scenario_agriculture',
      territory: { level: 'epci', code: '200000172' },
      parameters: { batimentsMachinesAgricoles: BATIMENTS, projection: { anneeHorizon: 2050 } },
    })._unsafeUnwrap()
    expect(result.agricultureEvolution).not.toHaveProperty('geneticSelectionReduction')
    expect(Number(result.agricultureEvolution?.gasDecarbonationReduction)).toBeGreaterThan(0)
  })

  it('exige anneeHorizon dans le bloc de projection', () => {
    expect(issuesOf({ anneeHorizon: undefined })).toMatchObject([
      { code: 'required', parameter: 'parameters.projection.anneeHorizon' },
    ])
  })

  it('refuse une réduction du facteur de chaleur hors de 0 à 1', () => {
    expect(issuesOf({ reductionFacteurChaleur: 1.5 })).toMatchObject([
      { code: 'out_of_range', parameter: 'parameters.projection.reductionFacteurChaleur' },
    ])
  })

  it('calcule aussi une EPCI : Métropole de Lyon n’a pas besoin des effectifs', () => {
    const result = combine({
      id: 'scenario_agriculture',
      territory: { level: 'epci', code: '200000172' },
      parameters: { batimentsMachinesAgricoles: BATIMENTS, projection: { anneeHorizon: 2032, decarbonationElectricite: ELECTRICITY } },
    })._unsafeUnwrap()
    expect(Number(result.agricultureEvolution?.electricityDecarbonationReduction)).toBeGreaterThan(0)
  })
})

describe('createDefaultCombiner, émissions hors périmètre saisies', () => {
  const PERSONNES = {
    id: 'scenario_personnes',
    parameters: { fractionFerroviaireTransportsCollectifs: '0' },
    neutral: { baisseConsommationVoiture: 0, baisseConsommationTransportsCollectifs: 0, baisseFacteurBiocarburants: 0 },
  }

  const SCENARIOS = [
    PERSONNES,
    { id: 'scenario_marchandises', parameters: {}, neutral: { hausseIncorporationBiocarburants: 0, baisseConsommationVoiture: 0 } },
    {
      id: 'scenario_residentiel',
      parameters: { sobriete: { fractionMenagesSobres: '0.5', fractionReductionConsommation: '0.2' } },
      neutral: {},
    },
  ]

  function projectionOf({ id, parameters, neutral }: (typeof SCENARIOS)[number], extra: object) {
    return combine({
      id,
      territory: TERRITORY,
      parameters: { ...parameters, projection: { evolutionPopulation: '0.04', anneeHorizon: 2030, ...neutral, ...extra } },
    })
  }

  it.each(SCENARIOS)('projette les émissions hors périmètre avec la population : 1 000 × 1,04 = 1 040 tCO2e pour $id', (scenario) => {
    const { projection } = projectionOf(scenario, { emissionsHorsPerimetre: 1000 })._unsafeUnwrap()
    expect(projection?.projectedOutOfScopeEmissions).toBe('1040')
    expect(projection?.projectedTotalEmissions).toBe(
      toBig(projection?.projectedEmissions ?? '').plus('1040').toFixed(),
    )
  })

  it.each(SCENARIOS)('n’annonce pas de hors périmètre sans saisie pour $id', (scenario) => {
    const { projection } = projectionOf(scenario, {})._unsafeUnwrap()
    expect(projection).not.toHaveProperty('projectedOutOfScopeEmissions')
    expect(projection).not.toHaveProperty('projectedTotalEmissions')
  })

  it.each(SCENARIOS)('annonce la valeur saisie parmi les hypothèses pour $id', (scenario) => {
    const result = projectionOf(scenario, { emissionsHorsPerimetre: 1000 })._unsafeUnwrap()
    expect(result.appliedAssumptions['outOfScopeEmissions']).toMatchObject({ value: '1000' })
  })

  it.each(SCENARIOS)('ne change pas netReduction : le hors périmètre n’est pas dans le périmètre des leviers pour $id', (scenario) => {
    const without = projectionOf(scenario, {})._unsafeUnwrap().projection
    const withOutOfScope = projectionOf(scenario, { emissionsHorsPerimetre: 1000 })._unsafeUnwrap().projection
    expect([withOutOfScope?.projectedEmissions, withOutOfScope?.netReduction]).toEqual([
      without?.projectedEmissions,
      without?.netReduction,
    ])
  })

  it.each(SCENARIOS)('refuse des émissions hors périmètre négatives, avec un exemple pour $id', (scenario) => {
    const error = projectionOf(scenario, { emissionsHorsPerimetre: -1 })._unsafeUnwrapErr()
    const [issue] = error.kind === 'invalid_request' ? error.issues : []
    expect(issue).toMatchObject({ code: 'out_of_range', parameter: 'parameters.projection.emissionsHorsPerimetre' })
    expect(issue?.message).toContain('par exemple')
  })
})

describe('createDefaultCombiner, scenario_personnes, hors périmètre par type de véhicule (feuille Scénario global transport, lignes 244 à 253)', () => {
  const ONLY_CARS = { voitures: 1000, deuxRoues: 0, busCars: 0 }

  function outOfScope({ projection = {}, parameters = {} }: { projection?: object; parameters?: object }) {
    return combine({
      id: 'scenario_personnes',
      territory: TERRITORY,
      parameters: {
        fractionFerroviaireTransportsCollectifs: '0',
        ...parameters,
        projection: {
          evolutionPopulation: '0.04',
          anneeHorizon: 2030,
          baisseConsommationVoiture: 0,
          baisseConsommationTransportsCollectifs: 0,
          baisseFacteurBiocarburants: 0,
          ...projection,
        },
      },
    })._unsafeUnwrap().projection?.projectedOutOfScopeEmissions
  }

  it('fait suivre aux voitures la population et la consommation : 10 % de moins donnent 1 000 × 1,04 × 0,9 = 936 tCO2e', () => {
    expect(outOfScope({ projection: { emissionsHorsPerimetreParVehicule: ONLY_CARS, baisseConsommationVoiture: 0.1 } })).toBe('936')
  })

  it('fait suivre aux deux-roues la population et les biocarburants, pas la consommation : 1 000 × 1,04 × 0,8 = 832 tCO2e', () => {
    expect(
      outOfScope({
        projection: {
          emissionsHorsPerimetreParVehicule: { voitures: 0, deuxRoues: 1000, busCars: 0 },
          baisseConsommationVoiture: 0.5,
          baisseFacteurBiocarburants: 0.2,
        },
      }),
    ).toBe('832')
  })

  it('fait suivre aux bus et cars la baisse de consommation des transports collectifs (matrice C19:Q27, Q24) : 1 000 × 1,04 × 0,5 = 520 tCO2e', () => {
    expect(
      outOfScope({
        projection: {
          emissionsHorsPerimetreParVehicule: { voitures: 0, deuxRoues: 0, busCars: 1000 },
          baisseConsommationTransportsCollectifs: 0.5,
        },
      }),
    ).toBe('520')
  })

  it('applique aux voitures l’électrification saisie dans les leviers, comme le tableur : 50 % de voitures électrifiées donnent 533,82 tCO2e en région 84', () => {
    const electrified = outOfScope({
      projection: { emissionsHorsPerimetreParVehicule: ONLY_CARS },
      parameters: { electrification: { fractionElectrificationVoiture: '0.5', fractionElectrificationBus: '0' } },
    })
    expect(electrified).toBe('533.82')
  })

  it('applique le mix électrique à la part électrique des voitures (matrice C19:Q27, O22) : une baisse de 50 % est à mi-chemin entre 0 et 100 %', () => {
    const electrification = { fractionElectrificationVoiture: '0.5', fractionElectrificationBus: '0' }
    const withMix = (decarbonationElectricite: number) =>
      toBig(
        outOfScope({
          projection: { emissionsHorsPerimetreParVehicule: ONLY_CARS, decarbonationElectricite },
          parameters: { electrification },
        }) ?? '',
      )
    const midpoint = withMix(0).plus(withMix(1)).dividedBy(2)
    expect([withMix(1).isLessThan(withMix(0)), withMix(0.5).minus(midpoint).abs().isLessThan('0.01')]).toEqual([true, true])
  })

  it('applique le mix électrique à la part électrique des bus et cars (matrice C19:Q27, O24)', () => {
    const electrification = { fractionElectrificationVoiture: '0', fractionElectrificationBus: '0.5' }
    const busOnly = { voitures: 0, deuxRoues: 0, busCars: 1000 }
    const withMix = (decarbonationElectricite: number) =>
      toBig(
        outOfScope({
          projection: { emissionsHorsPerimetreParVehicule: busOnly, decarbonationElectricite },
          parameters: { electrification },
        }) ?? '',
      )
    expect(withMix(1).isLessThan(withMix(0))).toBe(true)
  })

  it('refuse un hors périmètre saisi à la fois en total et par type de véhicule, avec un exemple', () => {
    const error = combine({
      id: 'scenario_personnes',
      territory: TERRITORY,
      parameters: {
        projection: {
          evolutionPopulation: 0,
          anneeHorizon: 2030,
          emissionsHorsPerimetre: 1000,
          emissionsHorsPerimetreParVehicule: ONLY_CARS,
        },
      },
    })._unsafeUnwrapErr()
    const [issue] = error.kind === 'invalid_request' ? error.issues : []
    expect(issue).toMatchObject({
      code: 'invalid_combination',
      parameter: 'parameters.projection.emissionsHorsPerimetreParVehicule',
    })
    expect(issue?.message).toContain('par exemple')
  })

  it('annonce la saisie par type de véhicule et sa chaîne d’évolutions', () => {
    const assumption = combine({
      id: 'scenario_personnes',
      territory: TERRITORY,
      parameters: { projection: { evolutionPopulation: 0, anneeHorizon: 2030, emissionsHorsPerimetreParVehicule: ONLY_CARS } },
    })._unsafeUnwrap().appliedAssumptions['outOfScopeEmissions']
    expect(assumption?.value).toBe('voitures 1000, deux-roues 0, bus et cars 0')
    expect(assumption?.source).toContain('le mix électrique s’applique aux voitures et aux bus et cars')
  })

  it('répartit un total avec la clé nationale de la SNBC3 en 2023, voitures 89,32 % : 1 040 × (1 − 0,1 × 0,8932) = 947,11 tCO2e', () => {
    expect(outOfScope({ projection: { emissionsHorsPerimetre: 1000, baisseConsommationVoiture: 0.1 } })).toBe('947.11')
  })
})

describe('createDefaultCombiner, scenario_marchandises, hors périmètre par type de véhicule (feuille Scénario global transport, lignes 244 à 253)', () => {
  function outOfScope(projection: object) {
    return combine({
      id: 'scenario_marchandises',
      territory: TERRITORY,
      parameters: {
        projection: {
          evolutionPopulation: '0.04',
          anneeHorizon: 2030,
          baisseConsommationPoidsLourdsThermiques: 0.5,
          hausseIncorporationBiocarburants: 0.1,
          baisseConsommationVoiture: 0,
          ...projection,
        },
      },
    })
  }

  function projectedOf(projection: object) {
    return outOfScope(projection)._unsafeUnwrap().projection?.projectedOutOfScopeEmissions
  }

  it('fait suivre aux véhicules utilitaires légers la population et les biocarburants : 1 000 × 1,04 × 0,9 = 936 tCO2e', () => {
    expect(projectedOf({ emissionsHorsPerimetreParVehicule: { vul: 1000, poidsLourds: 0, nonRoutier: 0 } })).toBe('936')
  })

  it('fait suivre aux véhicules utilitaires légers la baisse de consommation des voitures saisie (matrice C19:Q27, N25) : 1 000 × 1,04 × 0,8 × 0,9 = 748,8 tCO2e', () => {
    expect(
      projectedOf({ emissionsHorsPerimetreParVehicule: { vul: 1000, poidsLourds: 0, nonRoutier: 0 }, baisseConsommationVoiture: 0.2 }),
    ).toBe('748.8')
  })

  it('prend par défaut la baisse de consommation des voitures thermiques de la SNBC3 : 1 000 × 1,04 × 54,2954 ÷ 59,5303 × 0,9 = 853,69 tCO2e en 2030', () => {
    const projection = { emissionsHorsPerimetreParVehicule: { vul: 1000, poidsLourds: 0, nonRoutier: 0 } }
    const result = combine({
      id: 'scenario_marchandises',
      territory: TERRITORY,
      parameters: {
        projection: {
          evolutionPopulation: '0.04',
          anneeHorizon: 2030,
          baisseConsommationPoidsLourdsThermiques: 0.5,
          hausseIncorporationBiocarburants: 0.1,
          ...projection,
        },
      },
    })._unsafeUnwrap()
    expect(result.projection?.projectedOutOfScopeEmissions).toBe('853.69')
  })

  it('refuse une baisse de consommation des voitures hors de 0 à 1, avec un exemple', () => {
    const error = outOfScope({ baisseConsommationVoiture: 1.5 })._unsafeUnwrapErr()
    const [issue] = error.kind === 'invalid_request' ? error.issues : []
    expect(issue).toMatchObject({ code: 'out_of_range', parameter: 'parameters.projection.baisseConsommationVoiture' })
    expect(issue?.message).toContain('par exemple')
  })

  it('fait suivre aux poids lourds la population, la consommation et les biocarburants : 1 000 × 1,04 × 0,5 × 0,9 = 468 tCO2e', () => {
    expect(projectedOf({ emissionsHorsPerimetreParVehicule: { vul: 0, poidsLourds: 1000, nonRoutier: 0 } })).toBe('468')
  })

  it('fait suivre au non routier la seule population : 1 000 × 1,04 = 1 040 tCO2e', () => {
    expect(projectedOf({ emissionsHorsPerimetreParVehicule: { vul: 0, poidsLourds: 0, nonRoutier: 1000 } })).toBe('1040')
  })

  it('répartit un total avec la clé nationale de la SNBC3 en 2023, sans les poids lourds du périmètre des leviers : 1 040 × (0,7181 × 0,9 + 0,2819) = 965,32 tCO2e', () => {
    expect(projectedOf({ emissionsHorsPerimetre: 1000 })).toBe('965.32')
  })

  it('refuse un hors périmètre saisi à la fois en total et par type de véhicule, avec un exemple', () => {
    const error = outOfScope({
      emissionsHorsPerimetre: 1000,
      emissionsHorsPerimetreParVehicule: { vul: 0, poidsLourds: 0, nonRoutier: 1000 },
    })._unsafeUnwrapErr()
    const [issue] = error.kind === 'invalid_request' ? error.issues : []
    expect(issue).toMatchObject({
      code: 'invalid_combination',
      parameter: 'parameters.projection.emissionsHorsPerimetreParVehicule',
    })
    expect(issue?.message).toContain('par exemple')
  })

  it('annonce la saisie par type de véhicule', () => {
    const assumption = outOfScope({
      emissionsHorsPerimetreParVehicule: { vul: 1, poidsLourds: 2, nonRoutier: 3 },
    })._unsafeUnwrap().appliedAssumptions['outOfScopeEmissions']
    expect(assumption?.value).toBe('véhicules utilitaires légers 1, poids lourds 2, non routier 3')
  })
})

describe('createDefaultCombiner, scenario_utcatf', () => {
  const HAIES = { kilometresHaiesCreesParAn: '10' }
  const OCCUPATION = {
    hectaresBoisementParAn: '10',
    hectaresZonesHumidesParAn: '5',
    hectaresDesimpermeabilisationParAn: '2',
    anneesHorizon: '10',
  }
  const BOIS = { augmentationProductionBois: '0.1' }
  const PRATIQUES = {
    hectaresCulturesIntermediaires: '100',
    hectaresEnherbementPermanentVigne: '10',
    hectaresInterculturesHivernalesVigne: '10',
    hectaresAgroforesterie: '20',
    hectaresAllongementPrairiesTemporaires: '50',
  }
  const PARAMETERS = { haies: HAIES, occupationDesSols: OCCUPATION, produitsBois: BOIS, pratiquesStockantes: PRATIQUES }

  function alone() {
    return [
      estimate({ id: 'haies', parameters: HAIES }),
      estimate({ id: 'occupation_des_sols', territory: TERRITORY, parameters: OCCUPATION }),
      estimate({ id: 'produits_bois', territory: TERRITORY, parameters: BOIS }),
      estimate({ id: 'pratiques_stockantes', parameters: PRATIQUES }),
    ].map((result) => result._unsafeUnwrap().reduction)
  }

  it('additionne les quatre leviers indépendants dans l’ordre de la figure 8-7 (haies, produits bois, pratiques stockantes, occupation des sols), région 84', () => {
    const result = combine({ id: 'scenario_utcatf', territory: TERRITORY, parameters: PARAMETERS })._unsafeUnwrap()
    expect(result.steps.map(({ lever, reduction }) => [lever, reduction])).toEqual([
      ['haies', alone()[0]],
      ['produits_bois', alone()[2]],
      ['pratiques_stockantes', alone()[3]],
      ['occupation_des_sols', alone()[1]],
    ])
  })

  it('donne comme total la somme des leviers seuls et aucune émission de départ', () => {
    const result = combine({ id: 'scenario_utcatf', territory: TERRITORY, parameters: PARAMETERS })._unsafeUnwrap()
    const total = alone().reduce((sum, reduction) => sum.plus(reduction), toBig('0'))
    expect(result.reduction).toBe(total.toFixed())
    expect(result).not.toHaveProperty('baselineEmissions')
  })

  it('laisse inactifs les leviers sans bloc : seul le bois donne sa réduction', () => {
    const result = combine({ id: 'scenario_utcatf', territory: TERRITORY, parameters: { produitsBois: BOIS } })._unsafeUnwrap()
    expect([result.reduction, result.steps.map(({ lever }) => lever)]).toEqual([alone()[2], ['produits_bois']])
  })

  const PROJECTION = {
    anneeHorizon: 2030,
    kilometresHaiesArrachesParAn: 5,
    hectaresArtificialisesParAn: 20,
    hectaresArtificialisationEviteeParAn: 5,
    hectaresZonesHumidesDetruitesParAn: 2,
    hectaresPrairiesRetourneesParAn: 10,
    hectaresPrairiesPreserveesParAn: 3,
  }

  function projected(projection: object, parameters: object = { haies: HAIES, produitsBois: BOIS }) {
    return combine({
      id: 'scenario_utcatf',
      territory: TERRITORY,
      parameters: { ...parameters, projection },
    })
  }

  function issuesOf(projection: object) {
    return projected(projection).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
  }

  it('calcule l’évolution structurelle sur les données livrées, région 84, 2024 à 2030', () => {
    const result = projected(PROJECTION)._unsafeUnwrap()
    expect({ ...result.structuralEvolution, steps: undefined }).toEqual({
      referenceYear: '2024',
      horizonYear: '2030',
      emissions: {
        hedgeRemoval: '91.67',
        artificialisation: '42796.03',
        artificialisationAvoided: '-10699.01',
        wetlandDestruction: '1162.06',
        grasslandConversion: '5886.35',
        grasslandPreservation: '-1765.9',
        forestSinkDecline: '22773594.67',
      },
      netEmissions: '22811065.86',
      netBalance: '-22631995.4',
    })
  })

  it('détaille l’évolution comme les barres de la figure 8-7, une émission comptant en réduction négative', () => {
    const evolution = projected(PROJECTION)._unsafeUnwrap().structuralEvolution
    const emissions = evolution?.emissions
    expect(evolution?.steps.map(({ evolution: name, reduction }) => [name, reduction])).toEqual([
      ['hedge_removal', toBig(emissions?.hedgeRemoval ?? '').negated().toFixed()],
      ['forest_sink_decline', toBig(emissions?.forestSinkDecline ?? '').negated().toFixed()],
      ['artificialisation', toBig(emissions?.artificialisation ?? '').negated().toFixed()],
      ['artificialisation_limitation', toBig(emissions?.artificialisationAvoided ?? '').negated().toFixed()],
      ['grassland_conversion', toBig(emissions?.grasslandConversion ?? '').negated().toFixed()],
      ['grassland_preservation', toBig(emissions?.grasslandPreservation ?? '').negated().toFixed()],
      ['wetland_destruction', toBig(emissions?.wetlandDestruction ?? '').negated().toFixed()],
    ])
    const last = toBig(evolution?.steps.at(-1)?.cumulativeReduction ?? '')
    expect(last.plus(evolution?.netEmissions ?? '').abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })

  it('n’annonce que les tendances saisies, et toujours la chute du puits forestier de la SNBC3', () => {
    const evolution = projected({ anneeHorizon: 2030, hectaresArtificialisesParAn: 20 })._unsafeUnwrap().structuralEvolution
    expect(evolution?.steps.map(({ evolution: name }) => name)).toEqual(['forest_sink_decline', 'artificialisation'])
  })

  it('ne change ni la réduction ni les étapes des leviers', () => {
    const without = combine({ id: 'scenario_utcatf', territory: TERRITORY, parameters: { haies: HAIES, produitsBois: BOIS } })._unsafeUnwrap()
    const withEvolution = projected(PROJECTION)._unsafeUnwrap()
    expect([withEvolution.reduction, withEvolution.steps]).toEqual([without.reduction, without.steps])
  })

  it('n’annonce pas d’évolution structurelle sans bloc projection', () => {
    const result = combine({ id: 'scenario_utcatf', territory: TERRITORY, parameters: { haies: HAIES } })._unsafeUnwrap()
    expect(result).not.toHaveProperty('structuralEvolution')
  })

  it('remplace la limite d’absence de projection par celle des évolutions structurelles', () => {
    const limits = projected(PROJECTION)._unsafeUnwrap().limits.map(({ limit }) => limit)
    expect(limits).toContain('Évolutions structurelles saisies et puits forestier de la SNBC3')
    expect(limits).not.toContain('Estimation sur la base des données du territoire à date, sans projection dans le temps')
  })

  it('annonce les jeux de la projection : les surfaces et facteurs du sol et les séries SNBC3 de la forêt', () => {
    const datasets = projected(PROJECTION)._unsafeUnwrap().datasets.map(({ dataset }) => dataset)
    expect(datasets).toEqual(
      expect.arrayContaining(['occupation-des-sols/regions-facteurs', 'snbc3-foret/trajectories']),
    )
  })

  it('renvoie une évolution structurelle gelée', () => {
    const { structuralEvolution } = projected(PROJECTION)._unsafeUnwrap()
    expect([Object.isFrozen(structuralEvolution), Object.isFrozen(structuralEvolution?.emissions)]).toEqual([true, true])
  })

  it('déduit les nouvelles forêts saisies de la chute du puits : 1 MtCO2e par an de nouvelles forêts sur 6 ans donnent 905 585,19 tCO2e de moins en région 84', () => {
    const result = projected({ ...PROJECTION, tonnesCo2eNouvellesForetsParAn: 1000000 })._unsafeUnwrap()
    expect(result.structuralEvolution?.emissions.forestSinkDecline).toBe('21868009.48')
  })

  it('calcule aussi un département : Rhône', () => {
    const result = combine({
      id: 'scenario_utcatf',
      territory: { level: 'departement', code: '69' },
      parameters: { haies: HAIES, produitsBois: BOIS, projection: PROJECTION },
    })._unsafeUnwrap()
    expect(result.structuralEvolution?.emissions.forestSinkDecline).toBe('733638.25')
  })

  it('demande l’année d’horizon', () => {
    expect(issuesOf({ hectaresArtificialisesParAn: 1 })).toMatchObject([
      { code: 'required', parameter: 'parameters.projection.anneeHorizon' },
    ])
  })

  it.each([['2060'], ['2023'], ['bientôt'], ['2030.5']])('refuse l’année d’horizon %s, avec un exemple', (year) => {
    const [issue] = issuesOf({ anneeHorizon: year })
    expect(issue).toMatchObject({ code: 'out_of_range', parameter: 'parameters.projection.anneeHorizon' })
    expect(issue?.message).toContain('par exemple 2024')
  })

  it('refuse un horizon antérieur à la référence', () => {
    const [issue] = issuesOf({ anneeHorizon: 2026, anneeReference: 2030 })
    expect(issue).toMatchObject({ code: 'invalid_combination', parameter: 'parameters.projection.anneeHorizon' })
    expect(issue?.message).toContain('anneeReference')
  })

  it.each([
    ['kilometresHaiesArrachesParAn'],
    ['hectaresArtificialisesParAn'],
    ['tonnesCo2eNouvellesForetsParAn'],
    ['chutePuitsForestierNationaleTonnesCo2eParAn'],
  ])(
    'refuse un rythme négatif pour %s, avec un exemple',
    (parameter) => {
      const [issue] = issuesOf({ anneeHorizon: 2030, [parameter]: -1 })
      expect(issue).toMatchObject({ code: 'out_of_range', parameter: `parameters.projection.${parameter}` })
      expect(issue?.message).toContain('par exemple')
    },
  )

  it('refuse un paramètre de projection inconnu', () => {
    expect(issuesOf({ anneeHorizon: 2030, hectaresBoises: 1 })).toMatchObject([{ code: 'unknown_parameter' }])
  })

  it('refuse un bloc inconnu', () => {
    expect(
      combine({ id: 'scenario_utcatf', territory: TERRITORY, parameters: { foret: {} } })._unsafeUnwrapErr(),
    ).toMatchObject({ kind: 'invalid_request' })
  })

  describe('durée de l’occupation des sols', () => {
    const WITHOUT_YEARS = omit(OCCUPATION, ['anneesHorizon'])
    const SIX_YEARS = { ...WITHOUT_YEARS, anneesHorizon: '6' }

    function occupationReduction(parameters: object) {
      return combine({
        id: 'scenario_utcatf',
        territory: TERRITORY,
        parameters,
      }).map(({ steps }) => steps.find(({ lever }) => lever === 'occupation_des_sols')?.reduction)
    }

    const ALONE_OVER_SIX_YEARS = estimate({
      id: 'occupation_des_sols',
      territory: TERRITORY,
      parameters: SIX_YEARS,
    })._unsafeUnwrap().reduction

    it('déduit anneesHorizon de la projection, 2030 − 2024 = 6 ans : même réduction que le levier seul sur 6 ans', () => {
      expect(
        occupationReduction({ occupationDesSols: WITHOUT_YEARS, projection: { anneeHorizon: 2030 } })._unsafeUnwrap(),
      ).toBe(ALONE_OVER_SIX_YEARS)
    })

    it('déduit anneesHorizon de l’année de référence saisie : 2030 − 2026 = 4 ans', () => {
      const alone = estimate({
        id: 'occupation_des_sols',
        territory: TERRITORY,
        parameters: { ...WITHOUT_YEARS, anneesHorizon: '4' },
      })._unsafeUnwrap().reduction
      expect(
        occupationReduction({
          occupationDesSols: WITHOUT_YEARS,
          projection: { anneeHorizon: 2030, anneeReference: 2026 },
        })._unsafeUnwrap(),
      ).toBe(alone)
    })

    it('accepte anneesHorizon quand il vaut la durée de la projection', () => {
      expect(
        occupationReduction({ occupationDesSols: SIX_YEARS, projection: { anneeHorizon: 2030 } })._unsafeUnwrap(),
      ).toBe(ALONE_OVER_SIX_YEARS)
    })

    it('refuse anneesHorizon quand il diffère de la durée de la projection, en donnant la valeur attendue', () => {
      const error = occupationReduction({
        occupationDesSols: OCCUPATION,
        projection: { anneeHorizon: 2030 },
      })._unsafeUnwrapErr()
      const [issue] = error.kind === 'invalid_request' ? error.issues : []
      expect(issue).toMatchObject({
        code: 'invalid_combination',
        parameter: 'parameters.occupationDesSols.anneesHorizon',
      })
      expect(issue?.message).toContain('6')
      expect(issue?.message).toContain('par exemple')
    })

    it('exige anneesHorizon sans projection', () => {
      const error = occupationReduction({ occupationDesSols: WITHOUT_YEARS })._unsafeUnwrapErr()
      const [issue] = error.kind === 'invalid_request' ? error.issues : []
      expect(issue).toMatchObject({ code: 'required', parameter: 'parameters.occupationDesSols.anneesHorizon' })
      expect(issue?.message).toContain('par exemple')
    })

    it('accepte une durée nulle quand l’horizon égale la référence', () => {
      expect(
        occupationReduction({
          occupationDesSols: WITHOUT_YEARS,
          projection: { anneeHorizon: 2030, anneeReference: 2030 },
        }).isOk(),
      ).toBe(true)
    })
  })
})

describe('createDefaultCombiner, scenario_residentiel', () => {
  const PARAMETERS = {
    renovation: { fractionParcRenove: '0.5' },
    changementSystemeChauffage: {
      fractionCibleElectricite: '0.5',
      fractionCibleGazNaturel: '0.2',
      fractionCibleFioul: '0.1',
      fractionCibleBois: '0.1',
      fractionCibleReseauChaleur: '0.1',
    },
    sobriete: { fractionMenagesSobres: '0.5', fractionReductionConsommation: '0.2' },
  }

  it('prend et annonce la baisse de 12 % par défaut de la sobriété', () => {
    const result = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: { sobriete: { fractionMenagesSobres: '0.5' } },
    })._unsafeUnwrap()
    const withTwelve = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: { sobriete: { fractionMenagesSobres: '0.5', fractionReductionConsommation: '0.12' } },
    })._unsafeUnwrap()
    expect({
      reduction: result.reduction,
      consumptionReduction: result.appliedAssumptions['consumptionReduction']?.value,
      announcedWhenGiven: Object.keys(withTwelve.appliedAssumptions).includes('consumptionReduction'),
    }).toEqual({ reduction: withTwelve.reduction, consumptionReduction: '0.12', announcedWhenGiven: false })
  })

  it('enchaîne les trois leviers sur les données livrées, région 84', () => {
    const result = combine({ id: 'scenario_residentiel', territory: TERRITORY, parameters: PARAMETERS })._unsafeUnwrap()
    expect({
      baselineEmissions: result.baselineEmissions,
      reduction: result.reduction,
      steps: result.steps.map(({ reduction, cumulativeReduction }) => [reduction, cumulativeReduction]),
      datasets: result.datasets.map(({ dataset }) => dataset),
      status: result.status,
    }).toEqual({
      baselineEmissions: '4686750.91',
      reduction: '2153746.15',
      steps: [
        ['754753.66', '754753.66'],
        ['1117547.52', '1872301.18'],
        ['281444.97', '2153746.15'],
      ],
      datasets: [
        'residentiel-sobriete/heat-networks',
        'residentiel-sobriete/regions',
        'residentiel-logements/logements-departement',
      ],
      status: 'workaround',
    })
  })

  it('donne pour premier levier celui du levier seul, et moins que la somme des leviers seuls', () => {
    const alone = [
      estimate({ id: 'residentiel_renovation', territory: TERRITORY, parameters: PARAMETERS.renovation }),
      estimate({
        id: 'residentiel_changement_systeme_chauffage',
        territory: TERRITORY,
        parameters: PARAMETERS.changementSystemeChauffage,
      }),
      estimate({ id: 'residentiel_sobriete', territory: TERRITORY, parameters: PARAMETERS.sobriete }),
    ].map((result) => result._unsafeUnwrap().reduction)
    expect(alone).toEqual(['754753.66', '1395655.64', '468675.09'])
  })

  it('ne lit pas les surfaces de logements sans la rénovation', () => {
    const result = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: { sobriete: PARAMETERS.sobriete },
    })._unsafeUnwrap()
    expect(result.datasets.map(({ dataset }) => dataset)).not.toContain('residentiel-logements/logements-departement')
  })

  it('renomme l’hypothèse des parts nationales de la rénovation quand le changement de système est demandé', () => {
    const both = combine({ id: 'scenario_residentiel', territory: TERRITORY, parameters: PARAMETERS })._unsafeUnwrap()
    const renovationOnly = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: { renovation: PARAMETERS.renovation },
    })._unsafeUnwrap()
    expect(Object.keys(both.appliedAssumptions)).toContain('renovationNationalHeatingShares')
    expect(Object.keys(renovationOnly.appliedAssumptions)).toContain('nationalHeatingShares')
  })

  it('annonce les parts non précisées quand une part cible manque', () => {
    const result = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: {
        changementSystemeChauffage: { fractionCibleElectricite: '0.5', fractionCibleGazNaturel: '0.5' },
      },
    })._unsafeUnwrap()
    expect(Object.keys(result.appliedAssumptions)).toContain('unspecifiedTargetShares')
  })

  it('projette la population sur les données livrées : +4 % donnent 2 550 182,72 tCO2e en région 84', () => {
    const result = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: { ...PARAMETERS, projection: { evolutionPopulation: '0.04', anneeHorizon: 2030 } },
    })._unsafeUnwrap()
    expect({ ...result.projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '1.04',
      projectedEmissions: '2550182.72',
      netReduction: '2136568.19',
    })
    expect(Object.keys(result.appliedAssumptions)).toContain('populationEvolution')
  })

  it('applique la densification des résidents et des nouveaux habitants (feuille SG Résidentiel, E250:J252) : +4 %, 10 % et 20 % donnent 2 310 917,32 tCO2e', () => {
    const result = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: {
        ...PARAMETERS,
        projection: {
          evolutionPopulation: '0.04',
          anneeHorizon: 2030,
          densificationResidents: '0.1',
          densificationNouveauxArrivants: '0.2',
        },
      },
    })._unsafeUnwrap()
    expect({ ...result.projection, steps: undefined }).toEqual({
      horizonYear: '2030',
      populationFactor: '1.04',
      habitedSurfaceFactor: '0.942424',
      projectedEmissions: '2310917.32',
      netReduction: '2375833.59',
    })
    expect(result.appliedAssumptions['housingDensification']?.value).toBe('résidents 0.1, nouveaux habitants 0.2')
  })

  it('prend pour les nouveaux habitants la densification des résidents quand elle n’est pas saisie, et l’annonce', () => {
    const projectionWith = (densification: object) =>
      combine({
        id: 'scenario_residentiel',
        territory: TERRITORY,
        parameters: { ...PARAMETERS, projection: { evolutionPopulation: '0.04', anneeHorizon: 2030, ...densification } },
      })._unsafeUnwrap()
    const residentsOnly = projectionWith({ densificationResidents: '0.1' })
    const both = projectionWith({ densificationResidents: '0.1', densificationNouveauxArrivants: '0.1' })
    expect(residentsOnly.projection).toEqual(both.projection)
    expect(residentsOnly.appliedAssumptions['housingDensification']?.value).toBe('résidents 0.1, nouveaux habitants 0.1')
  })

  it('remplace la limite d’absence de projection par celle de la population et de la densification', () => {
    const limits = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: { sobriete: PARAMETERS.sobriete, projection: { evolutionPopulation: '0', anneeHorizon: 2030 } },
    })._unsafeUnwrap().limits.map(({ limit }) => limit)
    expect(limits).toContain('Projection limitée à la population, à la densification et aux évolutions saisies')
    expect(limits).not.toContain('Estimation sur la base des données du territoire à date, sans projection dans le temps')
  })

  it('garde la surface des résidents quand seule la densification des nouveaux habitants est saisie, et l’annonce', () => {
    const result = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: {
        ...PARAMETERS,
        projection: { evolutionPopulation: '0.04', anneeHorizon: 2030, densificationNouveauxArrivants: '0.2' },
      },
    })._unsafeUnwrap()
    expect(result.projection?.habitedSurfaceFactor).toBe('1.033333')
    expect(result.appliedAssumptions['housingDensification']?.value).toBe('résidents 0, nouveaux habitants 0.2')
  })

  it.each(['densificationResidents', 'densificationNouveauxArrivants'])('refuse une densification de −100 % ou moins, avec un exemple : %s', (parameter) => {
    const [issue] = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: { projection: { evolutionPopulation: '0', anneeHorizon: 2030, [parameter]: '-1' } },
    }).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
    expect(issue).toMatchObject({ code: 'out_of_range', parameter: `parameters.projection.${parameter}` })
    expect(issue?.message).toContain('par exemple 0.1')
  })

  it('refuse l’ancien paramètre des m² par habitant', () => {
    const result = combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: { projection: { evolutionPopulation: '0', anneeHorizon: 2030, evolutionSurfaceParHabitant: '0.02' } },
    })
    expect(result.isErr()).toBe(true)
  })

  it('calcule aussi un département : Rhône', () => {
    const result = combine({
      id: 'scenario_residentiel',
      territory: { level: 'departement', code: '69' },
      parameters: PARAMETERS,
    })._unsafeUnwrap()
    expect([result.baselineEmissions, result.reduction]).toEqual(['1147014.9', '557522.41'])
  })
})

describe('createDefaultCombiner, scenario_residentiel, évolutions saisies', () => {
  const SOBRIETE = { fractionMenagesSobres: '0.5', fractionReductionConsommation: '0.2' }
  const ELECTRICITY = 0.26
  const GAS = 0.12

  function projected(projection: object) {
    return combine({
      id: 'scenario_residentiel',
      territory: TERRITORY,
      parameters: { sobriete: SOBRIETE, projection: { evolutionPopulation: 0, anneeHorizon: 2030, ...projection } },
    })
  }

  const ZERO_GAS = 0
  const GAS_SERIES = 0.12
  const BIOMETHANE_GAIN = 0.26

  function emissionsOf(projection: object) {
    return toBig(projected({ decarbonationGaz: ZERO_GAS, ...projection })._unsafeUnwrap().projection?.projectedEmissions ?? '')
  }

  function emissionsWithDefaultGas(projection: object) {
    return toBig(projected(projection)._unsafeUnwrap().projection?.projectedEmissions ?? '')
  }

  function issuesOf(projection: object) {
    return projected(projection).match(
      () => [],
      (error) => (error.kind === 'invalid_request' ? error.issues : []),
    )
  }

  const WITHOUT_EVOLUTION = emissionsOf({})

  it('lit le mix gazier de la SNBC3 par défaut : 0,08 en 2030 × 0,9 × 11 549 396 MWh × 0,201168 = 167 282,56 tCO2e retranchés, région 84', () => {
    expect(WITHOUT_EVOLUTION.minus(emissionsWithDefaultGas({})).toFixed(2)).toBe('167282.56')
  })

  it('donne avec la valeur par défaut le même résultat que la série du biométhane saisie : 0,08, 0,17, 0,32, 0,51, 0,92', () => {
    expect(emissionsWithDefaultGas({ anneeHorizon: 2038 }).toFixed(2)).toBe(
      emissionsOf({ anneeHorizon: 2038, decarbonationGaz: BIOMETHANE_GAIN }).toFixed(2),
    )
  })

  it('annonce que le gaz saisi remplace la valeur de la SNBC3', () => {
    const entered = projected({ decarbonationGaz: GAS_SERIES })._unsafeUnwrap().appliedAssumptions['gasDecarbonation']
    expect(entered?.limit).toContain('remplace la valeur par défaut de la SNBC3')
  })

  it('annonce l’origine SNBC3 du mix gazier par défaut, et la valeur saisie quand elle existe', () => {
    const byDefault = projected({})._unsafeUnwrap().appliedAssumptions['gasDecarbonation']
    const entered = projected({ decarbonationGaz: GAS_SERIES })._unsafeUnwrap().appliedAssumptions['gasDecarbonation']
    expect([byDefault?.source, entered?.source]).toEqual([
      expect.stringContaining('run 3'),
      expect.stringContaining('Valeur saisie'),
    ])
  })

  it('retranche la décarbonation de l’électricité de 2032, 0,26, de la consommation restante : 0,26 × 0,9 × 18 560 404 MWh × 0,0349806 = 151 925,46 tCO2e, région 84', () => {
    const saved = WITHOUT_EVOLUTION.minus(emissionsOf({ anneeHorizon: 2032, decarbonationElectricite: ELECTRICITY }))
    expect(saved.toFixed(2)).toBe('151925.46')
  })

  it('retranche la décarbonation du gaz de 2032, 0,12 : 0,12 × 0,9 × 11 549 396 MWh × 0,201168 = 250 923,84 tCO2e', () => {
    const saved = WITHOUT_EVOLUTION.minus(emissionsOf({ anneeHorizon: 2032, decarbonationGaz: GAS }))
    expect(saved.toFixed(2)).toBe('250923.84')
  })

  it('retranche la baisse du facteur des réseaux de chaleur proportionnellement : 50 % retranche la moitié de 100 %', () => {
    const half = WITHOUT_EVOLUTION.minus(emissionsOf({ reductionFacteurChaleur: 0.5 }))
    const full = WITHOUT_EVOLUTION.minus(emissionsOf({ reductionFacteurChaleur: 1 }))
    expect(half.times(2).minus(full).abs().isLessThanOrEqualTo('0.02')).toBe(true)
    expect(full.isGreaterThan(0)).toBe(true)
  })

  it('augmente de 10 % la consommation restante avec l’effet rebond : les émissions projetées sont multipliées par 1,1', () => {
    const rebound = emissionsOf({ effetRebond: 0.1 })
    expect(rebound.minus(WITHOUT_EVOLUTION.times('1.1')).abs().isLessThanOrEqualTo('0.02')).toBe(true)
  })

  it('calcule l’effet rebond sur la consommation des leviers, sans la hausse de population : +50 % d’habitants et 10 % de rebond multiplient les émissions par 1,6, pas par 1,65', () => {
    const rebound = emissionsOf({ evolutionPopulation: 0.5, effetRebond: 0.1 })
    expect(rebound.minus(WITHOUT_EVOLUTION.times('1.6')).abs().isLessThanOrEqualTo('0.02')).toBe(true)
  })

  it('annonce l’année d’horizon et chaque hypothèse saisie', () => {
    const result = projected({
      anneeHorizon: 2032,
      decarbonationElectricite: ELECTRICITY,
      decarbonationGaz: GAS,
      reductionFacteurChaleur: 0.1,
      effetRebond: 0.05,
    })._unsafeUnwrap()
    expect(result.projection?.horizonYear).toBe('2032')
    expect(Object.keys(result.appliedAssumptions)).toEqual(
      expect.arrayContaining(['electricityDecarbonation', 'gasDecarbonation', 'heatDecarbonation', 'reboundEffect']),
    )
    expect(result.limits.map(({ limit }) => limit)).toContain(
      'Projection limitée à la population, à la densification et aux évolutions saisies',
    )
  })

  it('ne change pas la réduction des leviers', () => {
    const without = projected({})._unsafeUnwrap()
    const withEvolution = projected({ anneeHorizon: 2032, decarbonationElectricite: ELECTRICITY })._unsafeUnwrap()
    expect(withEvolution.reduction).toBe(without.reduction)
  })

  it('exige anneeHorizon dans le bloc de projection', () => {
    expect(issuesOf({ anneeHorizon: undefined })).toMatchObject([
      { code: 'required', parameter: 'parameters.projection.anneeHorizon' },
    ])
  })

  it.each([['effetRebond'], ['reductionFacteurChaleur']])('refuse %s hors de 0 à 1', (parameter) => {
    expect(issuesOf({ [parameter]: 1.5 })).toMatchObject([
      { code: 'out_of_range', parameter: `parameters.projection.${parameter}` },
    ])
  })
})

describe('createDefaultCombiner, détail de la projection (documentation, figure 8-4 et 8.2.3)', () => {
  const PERSONNES_LEVERS = {
    sobrieteDeplacements: { fractionReductionDistanceDomicileTravail: '0.1' },
    electrification: { fractionElectrificationVoiture: '0.1', fractionElectrificationBus: '0.1' },
  }

  function personnes(projection: object) {
    return combine({
      id: 'scenario_personnes',
      territory: TERRITORY,
      parameters: { ...PERSONNES_LEVERS, projection: { evolutionPopulation: '0.05', anneeHorizon: 2030, ...projection } },
    })._unsafeUnwrap()
  }

  function afterLevers(result: { baselineEmissions?: string; reduction: string }) {
    return toBig(result.baselineEmissions ?? '').minus(result.reduction)
  }

  it('détaille la projection des personnes dans l’ordre de la figure 8-4 : population et emplois, consommation, mix électrique, biocarburants', () => {
    const steps = personnes({ decarbonationElectricite: '0.15' }).projection?.steps
    expect(steps?.map(({ evolution }) => evolution)).toEqual([
      'population_employment',
      'vehicle_consumption',
      'electricity_mix',
      'biofuels',
    ])
  })

  it('omet le mix électrique des personnes quand il n’est pas saisi', () => {
    expect(personnes({}).projection?.steps?.map(({ evolution }) => evolution)).not.toContain('electricity_mix')
  })

  it('chiffre la population des personnes : − 5 % des émissions après les leviers pour +5 %', () => {
    const result = personnes({})
    const [population] = result.projection?.steps ?? []
    const expected = afterLevers(result).times('-0.05')
    expect(toBig(population?.reduction ?? '').minus(expected).abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })

  it('cumule, pour les personnes, l’écart entre les émissions après les leviers et les émissions projetées', () => {
    const result = personnes({ decarbonationElectricite: '0.15' })
    const last = toBig(result.projection?.steps?.at(-1)?.cumulativeReduction ?? '')
    const expected = afterLevers(result).minus(result.projection?.projectedEmissions ?? '')
    expect(last.minus(expected).abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })

  function marchandises(projection: object) {
    return combine({
      id: 'scenario_marchandises',
      territory: TERRITORY,
      parameters: {
        sobrieteLogistique: { fractionReductionTransportRoutier: '0.1' },
        projection: { evolutionPopulation: '0.05', anneeHorizon: 2030, ...projection },
      },
    })._unsafeUnwrap()
  }

  it('détaille la projection des marchandises dans l’ordre de la documentation (8.2.3) : population, consommation, mix électrique, biocarburants', () => {
    const steps = marchandises({ decarbonationElectricite: '0.15' }).projection?.steps
    expect(steps?.map(({ evolution }) => evolution)).toEqual([
      'population',
      'vehicle_consumption',
      'electricity_mix',
      'biofuels',
    ])
  })

  it('omet le mix électrique des marchandises quand il n’est pas saisi', () => {
    expect(marchandises({}).projection?.steps?.map(({ evolution }) => evolution)).toEqual([
      'population',
      'vehicle_consumption',
      'biofuels',
    ])
  })

  it('chiffre la population des marchandises : − 5 % des émissions après les leviers pour +5 %', () => {
    const result = marchandises({})
    const [population] = result.projection?.steps ?? []
    const expected = afterLevers(result).times('-0.05')
    expect(toBig(population?.reduction ?? '').minus(expected).abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })

  it('chiffre les biocarburants seuls des marchandises : 10 % de baisse du facteur thermique, sans autre évolution', () => {
    const result = marchandises({
      baisseConsommationPoidsLourdsThermiques: '0',
      baisseConsommationPoidsLourdsElectriques: '0',
      hausseIncorporationBiocarburants: '0.1',
      evolutionPopulation: '0',
    })
    const biofuels = result.projection?.steps?.find(({ evolution }) => evolution === 'biofuels')
    const projected = toBig(result.projection?.projectedEmissions ?? '')
    const expected = afterLevers(result).minus(projected)
    expect(toBig(biofuels?.reduction ?? '').minus(expected).abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })

  it('cumule, pour les marchandises, l’écart entre les émissions après les leviers et les émissions projetées', () => {
    const result = marchandises({ decarbonationElectricite: '0.15' })
    const last = toBig(result.projection?.steps?.at(-1)?.cumulativeReduction ?? '')
    const expected = afterLevers(result).minus(result.projection?.projectedEmissions ?? '')
    expect(last.minus(expected).abs().isLessThanOrEqualTo('0.01')).toBe(true)
  })
})

describe('CombinationRequestInput', () => {
  it('type une requête de scénario avant son envoi : un scénario de déchets sans levier', () => {
    const request: CombinationRequestInput = {
      id: 'scenario_dechets',
      territory: { level: 'region', code: '84' },
      parameters: {},
    }
    expect(combine(request)._unsafeUnwrap().reduction).toBe('0')
  })
})
