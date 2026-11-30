import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { expandUnionIssue } from './expand-union-issue.ts'

const MESSAGE = 'Donnez commune seul, ou stockage et incineration ensemble'

const reductionSchema = z.union(
  [
    z.strictObject({ commune: z.number().max(1) }),
    z.strictObject({ stockage: z.number().max(1), incineration: z.number().max(1) }),
  ],
  { error: MESSAGE },
)

const requestSchema = z.strictObject({ parameters: z.strictObject({ sobriete: reductionSchema }) })

function expand(schema: z.ZodType, input: unknown) {
  const parsed = schema.safeParse(input)
  if (parsed.success) throw new Error('la saisie devait être refusée')
  return parsed.error.issues.flatMap((issue) => expandUnionIssue({ issue, input }))
}

function summary(input: unknown) {
  return expand(requestSchema, { parameters: { sobriete: input } }).map(({ issue, path }) => ({
    code: issue.code,
    path,
  }))
}

describe('expandUnionIssue', () => {
  it('garde une erreur qui n’est pas une union, avec son chemin', () => {
    const [located] = expand(requestSchema, { parameters: { sobriete: { commune: 0.5 }, extra: 1 } })
    expect(located).toMatchObject({ issue: { code: 'unrecognized_keys' }, path: ['parameters'] })
  })

  it('remonte l’erreur de valeur de la branche reconnue, avec son chemin complet', () => {
    expect(summary({ commune: 1.5 })).toEqual([
      { code: 'too_big', path: ['parameters', 'sobriete', 'commune'] },
    ])
  })

  it('remonte l’erreur de valeur de la branche par mode quand les deux champs sont donnés', () => {
    expect(summary({ stockage: 9, incineration: 0.1 })).toEqual([
      { code: 'too_big', path: ['parameters', 'sobriete', 'stockage'] },
    ])
  })

  it('remonte l’erreur de type d’un champ présent', () => {
    expect(summary({ commune: true })).toEqual([
      { code: 'invalid_type', path: ['parameters', 'sobriete', 'commune'] },
    ])
  })

  it('garde l’erreur d’union quand un seul champ par mode est donné', () => {
    expect(summary({ stockage: 0.1 })).toEqual([
      { code: 'invalid_union', path: ['parameters', 'sobriete'] },
    ])
  })

  it('garde l’erreur d’union pour un bloc vide, avec le message du schéma', () => {
    const [located] = expand(requestSchema, { parameters: { sobriete: {} } })
    expect(located).toMatchObject({
      issue: { code: 'invalid_union', message: MESSAGE },
      path: ['parameters', 'sobriete'],
    })
  })

  it('garde l’erreur d’union pour un mélange des deux formes', () => {
    expect(summary({ commune: 0.5, stockage: 0.1, incineration: 0.2 })).toEqual([
      { code: 'invalid_union', path: ['parameters', 'sobriete'] },
    ])
  })

  it('garde l’erreur d’une union sans branche, comme un identifiant de levier inconnu', () => {
    const schema = z.discriminatedUnion('id', [z.strictObject({ id: z.literal('a') })])
    const [located] = expand(schema, { id: 'b' })
    expect(located).toMatchObject({ issue: { code: 'invalid_union' }, path: ['id'] })
  })
})
