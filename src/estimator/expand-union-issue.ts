import type { z } from 'zod'

type Issue = z.core.$ZodIssue

type Path = readonly PropertyKey[]

type LocatedIssue = { readonly issue: Issue; readonly path: Path }

function valueAt(input: unknown, path: Path): unknown {
  return path.reduce<unknown>((current, key) => Reflect.get(Object(current), key), input)
}

function isStructural({ issue, input, path }: { issue: Issue; input: unknown; path: Path }): boolean {
  return issue.code === 'unrecognized_keys' || valueAt(input, [...path, ...issue.path]) === undefined
}

function expandUnionIssue({
  issue,
  input,
  basePath = [],
}: {
  issue: Issue
  input: unknown
  basePath?: Path
}): readonly LocatedIssue[] {
  const path = [...basePath, ...issue.path]
  if (issue.code !== 'invalid_union') return [{ issue, path }]
  const valueBranches = issue.errors.filter(
    (branch) => branch.length > 0 && !branch.some((nested) => isStructural({ issue: nested, input, path })),
  )
  const [onlyBranch] = valueBranches
  if (valueBranches.length !== 1 || onlyBranch === undefined) return [{ issue, path }]
  return onlyBranch.flatMap((nested) => expandUnionIssue({ issue: nested, input, basePath: path }))
}

export { expandUnionIssue, valueAt }
export type { LocatedIssue, Path }
