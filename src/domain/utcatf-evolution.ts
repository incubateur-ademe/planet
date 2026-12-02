import type BigNumber from 'bignumber.js'
import { sum, toBig } from './big-number.ts'

type ConversionAreas = {
  readonly cropland: BigNumber
  readonly woodedGrassland: BigNumber
  readonly herbaceousGrassland: BigNumber
  readonly shrubGrassland: BigNumber
  readonly forestMixed: BigNumber
  readonly forestBroadleaf: BigNumber
  readonly forestConifer: BigNumber
  readonly forestPoplar: BigNumber
}

type InverseConversionFactors = {
  readonly toArtificial: {
    readonly cropland: BigNumber
    readonly woodedGrassland: BigNumber
    readonly herbaceousGrassland: BigNumber
    readonly shrubGrassland: BigNumber
    readonly forestMixed: BigNumber
    readonly forestBroadleaf: BigNumber
    readonly forestConifer: BigNumber
    readonly forestPoplar: BigNumber
  }
  readonly wetlandToGrassland: {
    readonly wooded: BigNumber
    readonly herbaceous: BigNumber
    readonly shrub: BigNumber
  }
  readonly grasslandToCropland: {
    readonly wooded: BigNumber
    readonly herbaceous: BigNumber
    readonly shrub: BigNumber
  }
}

type WeightedFlux = { readonly area: BigNumber; readonly flux: BigNumber }

// Source : choix de conception, non validé : sans aucune surface de départ, le facteur moyen d'une conversion vaut 0 plutôt qu'une division par zéro
const NO_EMISSION_FACTOR: BigNumber = toBig('0')

// Source : feuille SG UTCATF du tableur PlanET, forme « émises par la destruction de Zones Humides » : facteurs zones humides vers prairie et vers culture pondérés par « Surface de prairie » et « Surface de culture » ÷ « Total surfaces cultures et prairies » ; ALDO Flux 2 n'a pas de conversion des zones humides vers les cultures : sa part compte 0 (choix de conception, non validé)
const WETLAND_TO_CROPLAND_FLUX: BigNumber = toBig('0')

// Source : documentation fonctionnelle PlanET (juin 2026), 8.2.7 : le stock de carbone d'une haie est de 100 tC par km (ADEME, « Stocks de bois et de carbone dans les haies bocagères françaises », p. 41), à multiplier par 44/12 pour l'exprimer en tCO2e
const HEDGE_CARBON_STOCK_TC_PER_KM: BigNumber = toBig('100')

// Source : feuille SG UTCATF du tableur PlanET, ligne 124 : « part de variation de stock au bout de 20 ans utilisé dans ALDO et issu de Arrouays et al. 2002 » ; la valeur n'est pas écrite dans la feuille, 100 % retenu (choix de conception, non validé)
const HEDGE_STOCK_SHARE_AT_TWENTY_YEARS: BigNumber = toBig('1')

// Source : feuille SG UTCATF du tableur PlanET, forme « émissions par l'arrachage des haies » : le facteur à 20 ans est divisé par 20 pour donner une part annuelle ; documentation fonctionnelle PlanET (juin 2026), 8.2.7 : « à linéariser sur 20 ans », d'où au plus 20 années d'arrachage qui déstockent encore à l'horizon
const HEDGE_KINETICS_YEARS: BigNumber = toBig('20')

// Source : masses molaires : 44 g/mol pour le CO2 et 12 g/mol pour le carbone
const CO2_PER_CARBON_NUMERATOR: BigNumber = toBig('44')

// Source : masses molaires : 44 g/mol pour le CO2 et 12 g/mol pour le carbone
const CO2_PER_CARBON_DENOMINATOR: BigNumber = toBig('12')

// Source : le fichier SNBC3 donne les émissions et les prélèvements forestiers en millions de tonnes de CO2 (feuille UTCATF) : 1 Mt = 1 000 000 t
const TONNES_PER_MEGATONNE: BigNumber = toBig('1000000')

function averageEmissionFactor(entries: readonly WeightedFlux[]): BigNumber {
  const totalArea = sum(entries.map(({ area }) => area))
  if (totalArea.isZero()) return NO_EMISSION_FACTOR
  const weightedFlux = sum(entries.map(({ area, flux }) => area.times(flux)))
  const averageFlux = weightedFlux.dividedBy(totalArea)
  return averageFlux.negated()
}

function calculateArtificialisationEmissionFactor({
  areas,
  factors,
}: {
  areas: ConversionAreas
  factors: InverseConversionFactors
}): BigNumber {
  return averageEmissionFactor([
    { area: areas.cropland, flux: factors.toArtificial.cropland },
    { area: areas.woodedGrassland, flux: factors.toArtificial.woodedGrassland },
    { area: areas.herbaceousGrassland, flux: factors.toArtificial.herbaceousGrassland },
    { area: areas.shrubGrassland, flux: factors.toArtificial.shrubGrassland },
    { area: areas.forestMixed, flux: factors.toArtificial.forestMixed },
    { area: areas.forestBroadleaf, flux: factors.toArtificial.forestBroadleaf },
    { area: areas.forestConifer, flux: factors.toArtificial.forestConifer },
    { area: areas.forestPoplar, flux: factors.toArtificial.forestPoplar },
  ])
}

function calculateWetlandDestructionEmissionFactor({
  areas,
  factors,
}: {
  areas: ConversionAreas
  factors: InverseConversionFactors
}): BigNumber {
  return averageEmissionFactor([
    { area: areas.woodedGrassland, flux: factors.wetlandToGrassland.wooded },
    { area: areas.herbaceousGrassland, flux: factors.wetlandToGrassland.herbaceous },
    { area: areas.shrubGrassland, flux: factors.wetlandToGrassland.shrub },
    { area: areas.cropland, flux: WETLAND_TO_CROPLAND_FLUX },
  ])
}

function calculateGrasslandConversionEmissionFactor({
  areas,
  factors,
}: {
  areas: ConversionAreas
  factors: InverseConversionFactors
}): BigNumber {
  return averageEmissionFactor([
    { area: areas.woodedGrassland, flux: factors.grasslandToCropland.wooded },
    { area: areas.herbaceousGrassland, flux: factors.grasslandToCropland.herbaceous },
    { area: areas.shrubGrassland, flux: factors.grasslandToCropland.shrub },
  ])
}

function calculateHedgeRemovalEmissions({
  removedKilometresPerYear,
  years,
}: {
  removedKilometresPerYear: BigNumber
  years: BigNumber
}): BigNumber {
  const activeYears = years.isGreaterThan(HEDGE_KINETICS_YEARS) ? HEDGE_KINETICS_YEARS : years
  const removedKilometres = removedKilometresPerYear.times(activeYears)
  const carbon = removedKilometres.times(HEDGE_CARBON_STOCK_TC_PER_KM)
  const carbonDioxideMass = carbon.times(CO2_PER_CARBON_NUMERATOR)
  const carbonDioxide = carbonDioxideMass.dividedBy(CO2_PER_CARBON_DENOMINATOR)
  const releasedAtTwentyYears = carbonDioxide.times(HEDGE_STOCK_SHARE_AT_TWENTY_YEARS)
  return releasedAtTwentyYears.dividedBy(HEDGE_KINETICS_YEARS)
}

function calculateNationalSinkDecline({
  sinkReference,
  sinkHorizon,
  harvestReference,
  harvestHorizon,
}: {
  sinkReference: BigNumber
  sinkHorizon: BigNumber
  harvestReference: BigNumber
  harvestHorizon: BigNumber
}): BigNumber {
  const nationalDeclineMegatonnes = sinkHorizon.minus(sinkReference)
  const harvestIncreaseMegatonnes = harvestHorizon.minus(harvestReference)
  const netDeclineMegatonnes = nationalDeclineMegatonnes.minus(harvestIncreaseMegatonnes)
  return netDeclineMegatonnes.times(TONNES_PER_MEGATONNE)
}

function calculateForestSinkDecline({
  nationalDecline,
  newForests,
  territoryForestHectares,
  nationalForestHectares,
}: {
  nationalDecline: BigNumber
  newForests: BigNumber
  territoryForestHectares: BigNumber
  nationalForestHectares: BigNumber
}): BigNumber {
  if (nationalForestHectares.isZero()) return NO_EMISSION_FACTOR
  const netDeclineTonnes = nationalDecline.minus(newForests)
  const territoryShare = territoryForestHectares.dividedBy(nationalForestHectares)
  return netDeclineTonnes.times(territoryShare)
}

export {
  calculateArtificialisationEmissionFactor,
  calculateForestSinkDecline,
  calculateGrasslandConversionEmissionFactor,
  calculateHedgeRemovalEmissions,
  calculateNationalSinkDecline,
  calculateWetlandDestructionEmissionFactor,
}
export type { ConversionAreas, InverseConversionFactors }
