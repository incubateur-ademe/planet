import { describe, expect, it } from 'vitest'
import { parseSourcedConstants } from './read-sourced-constants.ts'

describe('parseSourcedConstants', () => {
  it('lit le nom de la constante sous son commentaire, même sur plusieurs lignes', () => {
    const text = [
      '// Source : Base Empreinte, élément 1,',
      '// suite de la source',
      'export const FACTOR = 1',
      '',
      '  // Source : tableur, A1',
      '  const OTHER: BigNumber = toBig("2")',
    ].join('\n')
    expect(parseSourcedConstants({ file: 'domain/a.ts', text })).toEqual([
      { key: 'domain/a.ts#FACTOR', file: 'domain/a.ts', name: 'FACTOR', source: 'Base Empreinte, élément 1,' },
      { key: 'domain/a.ts#OTHER', file: 'domain/a.ts', name: 'OTHER', source: 'tableur, A1' },
    ])
  })

  it('garde la source la plus proche quand deux commentaires « // Source : » se suivent', () => {
    const text = ['// Source : ancienne', '// Source : récente', 'const FACTOR = 1'].join('\n')
    expect(parseSourcedConstants({ file: 'a.ts', text }).map(({ source }) => source)).toEqual(['récente'])
  })

  it('ignore une source qui ne précède pas une constante en majuscules', () => {
    const text = ['// Source : tableur', 'const schema = z.string()', '// Source : en fin de fichier'].join('\n')
    expect(parseSourcedConstants({ file: 'a.ts', text })).toEqual([])
  })
})
