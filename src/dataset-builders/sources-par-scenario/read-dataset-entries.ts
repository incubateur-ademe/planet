import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'

type DatasetSummary = {
  readonly id: string
  readonly link: string
  readonly vintage: string
  readonly retrievedOn: string
}

const manifestSummarySchema = z.object({
  datasets: z.array(
    z.object({ file: z.string(), link: z.string(), vintage: z.string(), retrievedOn: z.string() }),
  ),
})

// Source : data/<jeu>/manifest.json : chaque fichier de données est un CSV dont le nom, sans extension, forme l'identifiant du jeu lu par le code (par exemple reseaux-chaleur/networks)
const CSV_EXTENSION = /\.csv$/u

function summarizeManifest({ folder, json }: { folder: string; json: unknown }): readonly DatasetSummary[] {
  return manifestSummarySchema.parse(json).datasets.map(({ file, link, vintage, retrievedOn }) => ({
    id: `${folder}/${file.replace(CSV_EXTENSION, '')}`,
    link,
    vintage,
    retrievedOn,
  }))
}

function readDatasetSummaries(dataDirectory: string): readonly DatasetSummary[] {
  return readdirSync(dataDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .sort()
    .flatMap((folder) =>
      summarizeManifest({
        folder,
        json: JSON.parse(readFileSync(join(dataDirectory, folder, 'manifest.json'), 'utf8')),
      }),
    )
}

export { readDatasetSummaries, summarizeManifest }
export type { DatasetSummary }
