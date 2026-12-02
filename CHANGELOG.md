# Journal des versions

Les versions suivent le [versionnage sémantique](https://semver.org/lang/fr/). Tant que le paquet est en 0.x, une version mineure (0.x.0) peut contenir des changements cassants ; ils sont listés sous « Changements cassants ».

## 0.4.2 (2026-12-02)

### Corrections

- **`createSolver` ne lève plus d'exception sur une entrée malformée.** Le solveur accepte `unknown`, comme l'estimateur, et valide `request`, `solveFor` (texte non vide) et `targetReductionTco2e` avant tout accès. Il renvoie `invalid_request` avec une issue par champ fautif : `required` (absent), `invalid_type` (`solveFor` qui n'est pas un texte), `invalid_value` (`solveFor` vide). Un corps qui n'est pas un objet (`null`, `undefined`, nombre, tableau, texte) renvoie les trois champs en `required`. Avant, `solveFor` absent ou non texte, `null` et `undefined` levaient une `TypeError`. `SolveInput` reste exporté comme type de l'entrée valide.
- Une cible `targetReductionTco2e` absente est signalée `required` au lieu de `invalid_type`.

## 0.4.1 (2026-12-02)

### Nouveau

- Les six scénarios détaillent leur projection, dans l'ordre des barres des figures 8-2 à 8-7 de la documentation fonctionnelle :
  - `projection.steps` pour `scenario_residentiel`, `scenario_personnes`, `scenario_marchandises` et `scenario_dechets` ;
  - `agricultureEvolution.steps` pour `scenario_agriculture` ;
  - `structuralEvolution.steps` pour `scenario_utcatf`.

  Chaque étape donne `evolution`, `reduction` (positive quand les émissions baissent, négative quand elles montent) et `cumulativeReduction`. Types publics `ProjectionStep` et `ProjectionEvolution`. Aucun champ existant n'est retiré.

### Changements de comportement

- `augmentationOccupationVoiture` est borné à 5 places par voiture (au plus 2,57 depuis 1,4 passager) et `augmentationOccupationBus` à 100 places par bus (au plus 9 depuis 10 passagers). Une valeur saisie en pourcentage entier (`100` pour 100 %) est refusée avec `out_of_range`.
- `scenario_utcatf` liste ses leviers dans l'ordre de la figure 8-7 : `haies`, `produits_bois`, `pratiques_stockantes`, `occupation_des_sols`. Les réductions et le total ne changent pas ; les `cumulativeReduction` suivent le nouvel ordre.

## 0.4.0 (2026-12-02)

### Nouveau : scénarios globaux (`createCombiner`, `createDefaultCombiner`)

Six scénarios combinent les leviers d'un secteur et projettent le résultat à une année d'horizon, en suivant les onglets « Scénario global » du tableur :

- `scenario_dechets`, `scenario_marchandises`, `scenario_personnes`, `scenario_residentiel` : leviers enchaînés, chaque levier partant de l'état laissé par le précédent ;
- `scenario_agriculture`, `scenario_utcatf` : somme des leviers, que le tableur dit sans interdépendance.

Le bloc `projection` applique la population, l'emploi, la densification de l'habitat, la consommation des véhicules, les biocarburants, les mix électrique et gazier, la sélection génétique, les évolutions des sols et la chute du puits forestier. Les séries nationales viennent de la SNBC3 (run 3) par défaut ; chacune peut être remplacée par une valeur saisie. Les émissions hors périmètre se saisissent (`emissionsHorsPerimetre`, ou par type de véhicule pour les transports).

Nouveaux jeux de données : trajectoires SNBC3 des poids lourds et de la forêt, hypothèses nationales (voitures, biométhane, sélection génétique), émissions du transport en 2023, conversions inverses des sols (ALDO).

### Changements cassants

- **Paramètres des leviers en français.** Tous les noms de paramètres changent ; l'ancien nom est refusé (`unknown_parameter`). Correspondance complète ci-dessous. Les messages d'erreur sont aussi en français.
- **`anneeHorizon` obligatoire** dans tout bloc `projection` (2023 à 2050).
- **Décarbonation de l'électricité et du gaz** : une valeur unique à l'année d'horizon.
- **Corse** : hors du périmètre de PlanET V1 (`territory_out_of_scope`).
- **Résidentiel** : `evolutionSurfaceParHabitant` est remplacé par `densificationResidents` et `densificationNouveauxArrivants` ; `projection.surfaceFactor` devient `habitedSurfaceFactor` ; l'hypothèse `surfacePerInhabitantEvolution` devient `housingDensification`.

#### Correspondance des paramètres (0.3.0 → 0.4.0)

| Levier | 0.3.0 | 0.4.0 |
|---|---|---|
| `batiments_machines_agricoles` | `electricityReductionFraction` | `fractionReductionElectricite` |
| | `naturalGasReductionFraction` | `fractionReductionGazNaturel` |
| | `petroleumProductsReductionFraction` | `fractionReductionProduitsPetroliers` |
| | `heatReductionFraction` | `fractionReductionChaleur` |
| `dechets_mode_de_traitement` | `storageToIncinerationFraction` | `fractionStockageVersIncineration` |
| | `storageToMaterialRecoveryFraction` | `fractionStockageVersValorisationMatiere` |
| | `incinerationToMaterialRecoveryFraction` | `fractionIncinerationVersValorisationMatiere` |
| `dechets_sobriete` | `storageReductionFraction` | `fractionReductionStockage` |
| | `incinerationReductionFraction` | `fractionReductionIncineration` |
| | (nouveau) | `fractionReduction` : une réduction commune aux deux modes, au choix avec les deux réductions par mode |
| `elevage_durable` | `animals` | `animaux` |
| | `dairyCows`, `otherCattle`, `sows`, `otherPigs`, `goats`, `sheep`, `horses`, `mulesAndDonkeys`, `layingHens`, `broilers`, `otherPoultry` | `vachesLaitieres`, `autresBovins`, `truies`, `autresPorcins`, `chevres`, `ovins`, `chevaux`, `mulesEtAnes`, `poulesPondeuses`, `pouletsDeChair`, `autresVolailles` |
| | `headcountReductionFraction` | `fractionReductionEffectif` |
| | `entericEmissionReductionFraction` | `fractionReductionEmissionsEnteriques` |
| | `targetManureShares` : `liquid`, `solid`, `pasture`, `anaerobicDigestion` | `partsCiblesEffluents` : `liquide`, `solide`, `paturage`, `methanisation` |
| `fertilisation_azotee` | `nitrogenReductionFraction` | `fractionReductionAzote` |
| `haies` | `hedgeKmCreatedPerYear` | `kilometresHaiesCreesParAn` |
| `occupation_des_sols` | `afforestationHectaresPerYear` | `hectaresBoisementParAn` |
| | `desealingHectaresPerYear` | `hectaresDesimpermeabilisationParAn` |
| | `wetlandDevelopmentHectaresPerYear` | `hectaresZonesHumidesParAn` |
| | `horizonYears` | `anneesHorizon` |
| `pratiques_stockantes` | `intermediateCropsHectares` | `hectaresCulturesIntermediaires` |
| | `permanentVineyardGrassingHectares` | `hectaresEnherbementPermanentVigne` |
| | `winterIntercropVineyardHectares` | `hectaresInterculturesHivernalesVigne` |
| | `agroforestryHectares` | `hectaresAgroforesterie` |
| | `temporaryGrasslandExtensionHectares` | `hectaresAllongementPrairiesTemporaires` |
| `produits_bois` | `woodProductionIncrease` | `augmentationProductionBois` |
| `reseaux_chaleur` | `emissionFactorReductionFraction` | `fractionReductionFacteurEmission` |
| `residentiel_changement_systeme_chauffage` | `targetElectricityShareFraction` | `fractionCibleElectricite` |
| | `targetNaturalGasShareFraction` | `fractionCibleGazNaturel` |
| | `targetFuelOilShareFraction` | `fractionCibleFioul` |
| | `targetWoodShareFraction` | `fractionCibleBois` |
| | `targetHeatNetworkShareFraction` | `fractionCibleReseauChaleur` |
| `residentiel_renovation` | `renovatedParcFraction` | `fractionParcRenove` |
| `residentiel_sobriete` | `householdsApplyingSobrietyFraction` | `fractionMenagesSobres` |
| | `consumptionReductionFraction` | `fractionReductionConsommation` |
| `transport_marchandises_efficacite` | `ecodrivingApplicationFraction` | `fractionApplicationEcoconduite` |
| | `loadFactorIncrease` | `augmentationTauxChargement` |
| `transport_marchandises_electrification` | `additionalElectrifiedFleetFraction` | `fractionParcElectrifieSupplementaire` |
| `transport_marchandises_report_modal` | `roadToRailFraction` | `fractionRouteVersFerroviaire` |
| | `roadToWaterwayFraction` | `fractionRouteVersFluvial` |
| | `cyclologisticTonneKilometres` | `tonnesKilometresCyclologistique` |
| `transport_marchandises_sobriete_logistique` | `roadFreightReductionFraction` | `fractionReductionTransportRoutier` |
| `transport_personnes_efficacite` | `carEcodrivingApplicationFraction` | `fractionApplicationEcoconduiteVoiture` |
| | `busEcodrivingApplicationFraction` | `fractionApplicationEcoconduiteBus` |
| | `carPassengerIncrease` | `augmentationOccupationVoiture` |
| | `busPassengerIncrease` | `augmentationOccupationBus` |
| `transport_personnes_electrification` | `carElectrificationFraction` | `fractionElectrificationVoiture` |
| | `busElectrificationFraction` | `fractionElectrificationBus` |
| `transport_personnes_report_modal` | `carToPublicTransportFraction` | `fractionVoitureVersTransportsCollectifs` |
| | `carToActiveModesFraction` | `fractionVoitureVersModesActifs` |
| | `publicTransportToActiveModesFraction` | `fractionTransportsCollectifsVersModesActifs` |
| `transport_personnes_sobriete_deplacements` | `commutingDistanceReductionFraction` | `fractionReductionDistanceDomicileTravail` |
| les quatre leviers `transport_personnes_*` | `railShareFraction` | `fractionFerroviaireTransportsCollectifs` |

### Corrections de calcul (les résultats changent)

- Facteurs électriques des voitures, bus et poids lourds × 67,4 %, comme la documentation.
- Écoconduite des marchandises à 15 %.
- Changement de système de chauffage : un seul rendement par vecteur (équation 8) ; dans le scénario, base de chauffage après la rénovation.
- Sobriété résidentielle : baisse de 12 % par défaut.
- EPT du Grand Paris rattachés à la Métropole.
- Zones humides, haies arrachées et puits forestier comme la feuille `SG UTCATF`.
- Effet rebond calculé avant la mise à l'échelle de la surface.
- Hors périmètre des transports par type de véhicule, comme la matrice C19:Q27 du tableur (mix électrique, consommation des bus et des VUL).
- Bus au gaz avec leur propre consommation, sans biocarburants.

Le détail des choix et des écarts assumés est dans `docs/methodology/points-a-arbitrer.md` et `docs/methodology/combinaison-leviers-limites.md`.

## 0.3.0 et antérieures

Voir l'historique Git du dépôt.
