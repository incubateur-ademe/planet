import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ConstantKey } from './source-usage.ts'

type SourcedConstant = {
  readonly key: ConstantKey
  readonly file: string
  readonly name: string
  readonly source: string
}

type SourceFile = {
  readonly file: string
  readonly text: string
}

// Source : docs/methodology/conventions.md : chaque constante en majuscules porte un commentaire « // Source : » juste au-dessus
const SOURCE_PREFIX = '// Source :'

// Source : syntaxe TypeScript : un commentaire de ligne commence par //, et la source d'une constante peut s'étendre sur plusieurs lignes
const COMMENT_PREFIX = '//'

// Source : eslint.config.mjs, upperCaseConstantName : une constante sourcée est nommée en majuscules
const UPPER_CASE_CONSTANT = /^\s*(?:export\s+)?const\s+([A-Z][A-Z0-9_]*)\b/u

// Source : vitest.config.ts : les fichiers de test finissent par .spec.ts et ne portent pas de donnée du calcul
const SPEC_SUFFIX = '.spec.ts'

// Source : AGENTS.md : le code et les scripts sont en TypeScript
const TYPESCRIPT_SUFFIX = '.ts'

function declaredConstantAfter({ lines, index }: { lines: readonly string[]; index: number }): string | undefined {
  const following = lines.slice(index).slice(1)
  const commentCount = following.findIndex((line) => !line.trim().startsWith(COMMENT_PREFIX))
  const continuation = following.slice(0, commentCount)
  if (continuation.some((line) => line.trim().startsWith(SOURCE_PREFIX))) return undefined
  return UPPER_CASE_CONSTANT.exec(following[commentCount] ?? '')?.[1]
}

function parseSourcedConstants({ file, text }: SourceFile): readonly SourcedConstant[] {
  const lines = text.split('\n')
  return lines.flatMap((line, index) => {
    const trimmed = line.trim()
    if (!trimmed.startsWith(SOURCE_PREFIX)) return []
    const name = declaredConstantAfter({ lines, index })
    if (name === undefined) return []
    const key: ConstantKey = `${file}#${name}`
    return [{ key, file, name, source: trimmed.slice(SOURCE_PREFIX.length).trim() }]
  })
}

function readSourceFiles(sourceDirectory: string): readonly SourceFile[] {
  return readdirSync(sourceDirectory, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith(TYPESCRIPT_SUFFIX) && !file.endsWith(SPEC_SUFFIX))
    .sort()
    .map((file) => ({ file, text: readFileSync(join(sourceDirectory, file), 'utf8') }))
}

export { parseSourcedConstants, readSourceFiles }
export type { SourceFile, SourcedConstant }
