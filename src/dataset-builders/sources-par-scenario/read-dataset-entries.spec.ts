import { describe, expect, it } from 'vitest'
import { summarizeManifest } from './read-dataset-entries.ts'

describe('summarizeManifest', () => {
  it('nomme chaque fichier par son dossier et son nom sans extension', () => {
    const json = {
      datasets: [
        { file: 'networks.csv', link: 'https://exemple.fr', vintage: '2024', retrievedOn: '2026-10-07', checksum: 'x' },
      ],
    }
    expect(summarizeManifest({ folder: 'reseaux-chaleur', json })).toEqual([
      { id: 'reseaux-chaleur/networks', link: 'https://exemple.fr', vintage: '2024', retrievedOn: '2026-10-07' },
    ])
  })
})
