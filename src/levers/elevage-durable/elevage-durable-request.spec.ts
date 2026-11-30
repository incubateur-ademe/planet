import { describe, expect, it } from 'vitest'
import { elevageDurableRequestSchema } from './elevage-durable-request.ts'

const CURRENT_DAIRY_COW_SHARES = { liquide: '0.41', solide: '0.2', paturage: '0.39', methanisation: '0' }

function requestWith(animals: unknown) {
  return elevageDurableRequestSchema.safeParse({
    id: 'elevage_durable',
    territory: { level: 'region', code: '84' },
    parameters: { animaux: animals },
  })
}

function vachesLaitieres(overrides: Record<string, unknown> = {}) {
  return {
    vachesLaitieres: {
      fractionReductionEffectif: '0.1',
      partsCiblesEffluents: CURRENT_DAIRY_COW_SHARES,
      ...overrides,
    },
  }
}

function issuesOf(animals: unknown): readonly { path: string; message: string }[] {
  const result = requestWith(animals)
  if (result.success) return []
  return result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message }))
}

describe('elevageDurableRequestSchema', () => {
  it('accepte un animal avec ses trois paramètres', () => {
    expect(requestWith(vachesLaitieres({ fractionReductionEmissionsEnteriques: '0.05' })).success).toBe(true)
  })

  it('accepte un animal sans baisse du facteur entérique', () => {
    expect(requestWith(vachesLaitieres()).success).toBe(true)
  })

  it('accepte des parts de 100 % exactement, décimales comprises', () => {
    const partsCiblesEffluents = { liquide: '0.1', solide: '0.2', paturage: '0.3', methanisation: '0.4' }
    expect(requestWith(vachesLaitieres({ partsCiblesEffluents })).success).toBe(true)
  })

  it('refuse des parts dont la somme n’est pas 100 %', () => {
    const partsCiblesEffluents = { liquide: '0.5', solide: '0.2', paturage: '0.2', methanisation: '0' }
    expect(issuesOf(vachesLaitieres({ partsCiblesEffluents }))).toEqual([
      { path: 'parameters.animaux.vachesLaitieres.partsCiblesEffluents', message: 'les quatre parts doivent faire exactement 1, par exemple liquide 0.5, solide 0.3, paturage 0.2 et methanisation 0' },
    ])
  })

  it('refuse le lisier pour des ovins, sans facteur de conversion', () => {
    const ovins = {
      ovins: {
        fractionReductionEffectif: '0',
        partsCiblesEffluents: { liquide: '0.5', solide: '0.5', paturage: '0', methanisation: '0' },
      },
    }
    expect(issuesOf(ovins)).toEqual([
      {
        path: 'parameters.animaux.ovins.partsCiblesEffluents.liquide',
        message: 'le lisier n’est pas un mode de gestion possible pour ovins : mettez liquide à 0',
      },
    ])
  })

  it('refuse la méthanisation pour des poules, sans facteur', () => {
    const poulesPondeuses = {
      poulesPondeuses: {
        fractionReductionEffectif: '0',
        partsCiblesEffluents: { liquide: '0', solide: '0.5', paturage: '0', methanisation: '0.5' },
      },
    }
    expect(issuesOf(poulesPondeuses)).toEqual([
      {
        path: 'parameters.animaux.poulesPondeuses.partsCiblesEffluents.methanisation',
        message: 'la méthanisation n’a pas de facteur d’émission pour poulesPondeuses : mettez methanisation à 0',
      },
    ])
  })

  it('accepte le lisier et la méthanisation pour des bovins et des porcins', () => {
    const shares = { liquide: '0.5', solide: '0', paturage: '0', methanisation: '0.5' }
    const animals = Object.fromEntries(
      ['vachesLaitieres', 'autresBovins', 'truies', 'autresPorcins'].map((animal) => [
        animal,
        { fractionReductionEffectif: '0', partsCiblesEffluents: shares },
      ]),
    )
    expect(requestWith(animals).success).toBe(true)
  })

  it('refuse une requête qui ne change aucun animal', () => {
    expect(issuesOf({})).toEqual([
      { path: 'parameters.animaux', message: 'changez au moins un type d’animal, par exemple { vachesLaitieres: { fractionReductionEffectif: 0.1, partsCiblesEffluents: { … } } }' },
    ])
  })

  it.each([
    ['une fraction hors de 0 à 1', vachesLaitieres({ fractionReductionEffectif: '1.5' }), 'fractionReductionEffectif'],
    ['un texte', vachesLaitieres({ fractionReductionEmissionsEnteriques: 'abc' }), 'fractionReductionEmissionsEnteriques'],
  ])('refuse %s sans lever d’exception', (_label, animals, field) => {
    expect(issuesOf(animals).map(({ path }) => path)).toEqual([`parameters.animaux.vachesLaitieres.${field}`])
  })

  it('refuse une part qui n’est pas un nombre sans lever d’exception', () => {
    const partsCiblesEffluents = { ...CURRENT_DAIRY_COW_SHARES, liquide: 'abc' }
    expect(issuesOf(vachesLaitieres({ partsCiblesEffluents })).map(({ path }) => path)).toEqual([
      'parameters.animaux.vachesLaitieres.partsCiblesEffluents.liquide',
    ])
  })

  it('refuse un type d’animal inconnu et un paramètre manquant', () => {
    expect(issuesOf({ cows: {} }).length).toBeGreaterThan(0)
    expect(issuesOf({ vachesLaitieres: { fractionReductionEffectif: '0.1' } }).length).toBeGreaterThan(0)
  })
})
