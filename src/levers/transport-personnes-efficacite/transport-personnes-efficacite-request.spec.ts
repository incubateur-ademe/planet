import { describe, expect, it } from 'vitest'
import { transportPersonnesEfficaciteRequestSchema } from './transport-personnes-efficacite-request.ts'

function parseWith(increases: { augmentationOccupationVoiture: string; augmentationOccupationBus: string }) {
  return transportPersonnesEfficaciteRequestSchema.safeParse({
    id: 'transport_personnes_efficacite',
    territory: { level: 'region', code: '84' },
    parameters: { fractionApplicationEcoconduiteVoiture: '0', fractionApplicationEcoconduiteBus: '0', ...increases },
  })
}

describe('transportPersonnesEfficaciteRequestSchema, borne de l’augmentation du taux d’occupation', () => {
  it('accepte une voiture remplie jusqu’à 5 places : 1,4 × (1 + 2,57) = 4,998', () => {
    expect(parseWith({ augmentationOccupationVoiture: '2.57', augmentationOccupationBus: '0' }).success).toBe(true)
  })

  it('refuse une voiture au-delà de 5 places : 1,4 × (1 + 2,6) = 5,04, avec un exemple', () => {
    const result = parseWith({ augmentationOccupationVoiture: '2.6', augmentationOccupationBus: '0' })
    const [issue] = result.error?.issues ?? []
    expect(issue?.path).toEqual(['parameters', 'augmentationOccupationVoiture'])
    expect(issue?.message).toContain('par exemple')
  })

  it('accepte un bus rempli jusqu’à 100 places : 10 × (1 + 9) = 100', () => {
    expect(parseWith({ augmentationOccupationVoiture: '0', augmentationOccupationBus: '9' }).success).toBe(true)
  })

  it('refuse un bus au-delà de 100 places : 10 × (1 + 9,01) = 100,1', () => {
    const result = parseWith({ augmentationOccupationVoiture: '0', augmentationOccupationBus: '9.01' })
    const [issue] = result.error?.issues ?? []
    expect(issue?.path).toEqual(['parameters', 'augmentationOccupationBus'])
  })

  it('refuse un pourcentage saisi en entier : 100 pour 100 %', () => {
    expect(parseWith({ augmentationOccupationVoiture: '100', augmentationOccupationBus: '100' }).error?.issues).toHaveLength(2)
  })
})
