import { describe, expect, it } from 'vitest'
import { toBig } from './domain/big-number.ts'
import { createDefaultCombiner } from './create-default-combiner.ts'

const TERRITORY = { level: 'region', code: '84' }

const combine = createDefaultCombiner()

const SCENARIOS = [
  { id: 'scenario_personnes', parameters: { fractionFerroviaireTransportsCollectifs: '0' }, neutral: { anneeHorizon: 2023 } },
  { id: 'scenario_marchandises', parameters: {}, neutral: { anneeHorizon: 2023 } },
  {
    id: 'scenario_residentiel',
    parameters: { sobriete: { fractionMenagesSobres: '0.5', fractionReductionConsommation: '0.2' } },
    neutral: {},
  },
  { id: 'scenario_dechets', parameters: {}, neutral: {} },
]

const PROJECTED_SCENARIOS = SCENARIOS.filter(({ id }) => id !== 'scenario_dechets')

const INVENTORY = { source: 'saisie', emissions: '50000000' }

type Scenario = (typeof SCENARIOS)[number]

function withInventory({ id, parameters }: Scenario, inventaireADate: object = INVENTORY, projection?: object) {
  return combine({
    id,
    territory: TERRITORY,
    parameters: { ...parameters, inventaireADate, ...(projection === undefined ? {} : { projection }) },
  })
}

function expectWithinACent(actual: string | undefined, expected: ReturnType<typeof toBig>) {
  expect(toBig(actual ?? '').minus(expected).abs().isLessThanOrEqualTo('0.01'), `${actual ?? ''} ≠ ${expected.toFixed()}`).toBe(true)
}

function projectionOf(scenario: Scenario, extra: object) {
  return { evolutionPopulation: '0.04', anneeHorizon: 2030, ...scenario.neutral, ...extra }
}

describe('createDefaultCombiner, inventaire à date saisi (documentation fonctionnelle, 6.3)', () => {
  it.each(SCENARIOS)('renvoie la première colonne et sépare la part des leviers du hors périmètre, sans projection, pour $id', (scenario) => {
    const result = withInventory(scenario)._unsafeUnwrap()
    const outOfScope = toBig('50000000').minus(result.baselineEmissions ?? '')
    expect(result.inventoryAtDate).toEqual({
      source: 'saisie',
      emissions: '50000000',
      inScopeEmissions: result.baselineEmissions,
      outOfScopeEmissions: outOfScope.toFixed(),
    })
  })

  it.each(SCENARIOS)('ne renvoie pas d’inventaire sans saisie pour $id', (scenario) => {
    const result = combine({ id: scenario.id, territory: TERRITORY, parameters: scenario.parameters })._unsafeUnwrap()
    expect(result).not.toHaveProperty('inventoryAtDate')
    expect(result.appliedAssumptions).not.toHaveProperty('inventoryAtDate')
  })

  it.each(SCENARIOS)('annonce l’inventaire saisi parmi les hypothèses, avec sa source et ses limites, pour $id', (scenario) => {
    const assumption = withInventory(scenario)._unsafeUnwrap().appliedAssumptions['inventoryAtDate']
    expect(assumption?.value).toBe('50000000')
    expect(assumption?.source).toContain('6.3')
    expect(assumption?.limit).toContain('négatif')
  })

  it.each(SCENARIOS)('renvoie un hors périmètre négatif quand l’inventaire est inférieur à la part des leviers, pour $id', (scenario) => {
    const result = withInventory(scenario, { source: 'saisie', emissions: '0' })._unsafeUnwrap()
    expect(result.inventoryAtDate?.outOfScopeEmissions).toBe(toBig(result.baselineEmissions ?? '').negated().toFixed())
  })

  it.each(SCENARIOS)('refuse un inventaire négatif, avec un exemple, pour $id', (scenario) => {
    const error = withInventory(scenario, { source: 'saisie', emissions: '-1' })._unsafeUnwrapErr()
    const [issue] = error.kind === 'invalid_request' ? error.issues : []
    expect(issue).toMatchObject({ code: 'out_of_range', parameter: 'parameters.inventaireADate.emissions' })
    expect(issue?.message).toContain('par exemple')
  })

  it.each(SCENARIOS)('refuse une source inconnue pour $id', (scenario) => {
    const error = withInventory(scenario, { source: 'inconnue', emissions: '1' })._unsafeUnwrapErr()
    expect(error).toMatchObject({ kind: 'invalid_request' })
  })

  it.each(PROJECTED_SCENARIOS)('projette le hors périmètre déduit comme un hors périmètre saisi du même montant pour $id', (scenario) => {
    const inScope = withInventory(scenario)._unsafeUnwrap().baselineEmissions ?? ''
    const deduced = withInventory(scenario, INVENTORY, projectionOf(scenario, {}))._unsafeUnwrap().projection
    const entered = combine({
      id: scenario.id,
      territory: TERRITORY,
      parameters: {
        ...scenario.parameters,
        projection: projectionOf(scenario, { emissionsHorsPerimetre: toBig('50000000').minus(inScope).toFixed() }),
      },
    })._unsafeUnwrap().projection
    expect(toBig(deduced?.projectedOutOfScopeEmissions ?? '').minus(entered?.projectedOutOfScopeEmissions ?? '').abs().isLessThan('0.1')).toBe(true)
    expectWithinACent(
      deduced?.projectedTotalEmissions,
      toBig(deduced?.projectedEmissions ?? '').plus(deduced?.projectedOutOfScopeEmissions ?? ''),
    )
  })

  it.each(PROJECTED_SCENARIOS)('projette un hors périmètre déduit négatif pour $id', (scenario) => {
    const { projection } = withInventory(scenario, { source: 'saisie', emissions: '0' }, projectionOf(scenario, {}))._unsafeUnwrap()
    expect(toBig(projection?.projectedOutOfScopeEmissions ?? '').isNegative()).toBe(true)
  })

  it.each(SCENARIOS.filter(({ id }) => id === 'scenario_personnes' || id === 'scenario_marchandises'))(
    'annonce le hors périmètre déduit et sa répartition par la clé nationale de la SNBC3 pour $id',
    (scenario) => {
      const result = withInventory(scenario, INVENTORY, projectionOf(scenario, {}))._unsafeUnwrap()
      const assumption = result.appliedAssumptions['outOfScopeEmissions']
      expect(assumption?.value).toBe(result.inventoryAtDate?.outOfScopeEmissions)
      expect(assumption?.source).toContain('Déduit de l’inventaire à date')
      expect(assumption?.source).toContain('clé nationale')
    },
  )

  it('garde constant le hors périmètre des déchets (documentation, 8.3) : la population ne le projette pas', () => {
    const scenario = SCENARIOS.find(({ id }) => id === 'scenario_dechets') as Scenario
    const result = withInventory(scenario, INVENTORY, projectionOf(scenario, {}))._unsafeUnwrap()
    expect(result.projection?.projectedOutOfScopeEmissions).toBe(result.inventoryAtDate?.outOfScopeEmissions)
    expectWithinACent(
      result.projection?.projectedTotalEmissions,
      toBig(result.projection?.projectedEmissions ?? '').plus(result.inventoryAtDate?.outOfScopeEmissions ?? ''),
    )
  })

  it.each([
    ['scenario_personnes', 'emissionsHorsPerimetre', 1000],
    ['scenario_personnes', 'emissionsHorsPerimetreParVehicule', { voitures: 1000, deuxRoues: 0, busCars: 0 }],
    ['scenario_marchandises', 'emissionsHorsPerimetre', 1000],
    ['scenario_marchandises', 'emissionsHorsPerimetreParVehicule', { vul: 1000, poidsLourds: 0, nonRoutier: 0 }],
    ['scenario_residentiel', 'emissionsHorsPerimetre', 1000],
  ])('refuse pour %s l’inventaire avec %s, le hors périmètre se déduisant de l’inventaire, avec un exemple', (id, field, value) => {
    const scenario = SCENARIOS.find((candidate) => candidate.id === id) as Scenario
    const error = withInventory(scenario, INVENTORY, projectionOf(scenario, { [field]: value }))._unsafeUnwrapErr()
    const [issue] = error.kind === 'invalid_request' ? error.issues : []
    expect(issue).toMatchObject({ code: 'invalid_combination', parameter: 'parameters.inventaireADate' })
    expect(issue?.message).toContain('par exemple')
  })
})
