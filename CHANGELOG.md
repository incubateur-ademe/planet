# Journal des versions

Les versions suivent le [versionnage sémantique](https://semver.org/lang/fr/). Tant que le paquet est en 0.x, une version mineure (0.x.0) peut contenir des changements cassants ; ils sont listés sous « Changements cassants ».

## Non publié

### Ajouts

- **Bouquet des observatoires régionaux** (`data/orec-bouquet/`) : émissions du transport, du résidentiel et des déchets par EPCI, la dernière année publiée de 2021 à 2024.
- **Inventaire territorialisé du CITEPA** (`data/citepa-inventaire/`) : émissions de 2021 du transport, du résidentiel, des déchets et de l'agriculture par région, département et EPCI.
- **Rénovation par type de logement** : `residentiel_renovation` et le bloc `renovation` de `scenario_residentiel` acceptent `fractionParcRenoveParType` (`individuel`, `collectifPrive`, `collectifSocial`) au lieu de `fractionParcRenove`, comme le permet la documentation (7.2.2.2). Un type absent n'est pas rénové ; l'hypothèse `renovatedParcByType` l'annonce.
- **Inventaire à date** (`inventaireADate`) dans `scenario_personnes`, `scenario_marchandises`, `scenario_residentiel` et `scenario_dechets` : l'inventaire territorial du secteur, saisi (`{ source: 'saisie', emissions }`) lu dans l'inventaire territorialisé du CITEPA de 2021 (`{ source: 'citepa' }`, région, département et EPCI) ou dans le bouquet des observatoires régionaux (`{ source: 'observatoires' }`, EPCI seulement, CITEPA en secours annoncé par `fallback: true`) ; le transport réparti entre personnes et marchandises par `partTransportPersonnes`, à défaut par la part nationale de la SNBC3, 58,03 %). La réponse ajoute `inventoryAtDate` (`source`, `year`, `fallback`, `emissions`, `outOfScopeEmissions`, et pour le résidentiel avec le CITEPA `notInInventoryEmissions`, l'électricité et la chaleur des réseaux que le secteur Résidentiel du CITEPA ne compte pas, retirées de la part comparée) ; l'hypothèse `inventoryAtDate` annonce aussi les écarts de périmètre non corrigés : l'incinération avec récupération d'énergie pour les déchets, l'électricité des véhicules avec le CITEPA pour les transports, la première colonne du graphique en cascade et son partage entre la part des leviers (`leverScopeEmissions`) et le hors périmètre, avec ou sans projection. Avec `projection`, le hors périmètre déduit est projeté comme `emissionsHorsPerimetre`, constant pour les déchets. Il s'exclut avec `emissionsHorsPerimetre` et `emissionsHorsPerimetreParVehicule`.
- **Inventaire à date de l'agriculture et de l'UTCATF** (`inventaireADate` dans `scenario_agriculture` et `scenario_utcatf`) : pour l'agriculture, saisi ou lu dans le secteur Agriculture du CITEPA de 2021 ; pour l'UTCATF, solde net saisi avec son signe, négatif quand le territoire stocke ; `inventoryAtDate.emissionsAfterLevers` est l'inventaire moins la somme des réductions, les leviers indépendants ne renvoyant pas d'émissions de départ.

### Changements cassants

- **`baselineEmissions` devient `leverScopeEmissions`** dans la réponse du combineur : ce sont les émissions à date du périmètre des leviers, avant tout levier, et non celles du territoire. Le nouveau nom les distingue de l'inventaire à date (`inventoryAtDate.emissions`).
- **Paramètres d'évolution nationale verrouillés**, comme le tableur (feuille `Scénario global structure`, A54 : « fixés par la méthode »). Ils viennent de la SNBC3 et ne se saisissent plus ; les saisir renvoie `unknown_parameter`. Les paramètres d'évolution territoriale (population, emploi, densification, rythmes de l'UTCATF…) restent saisissables, comme le mix électrique et le facteur des réseaux de chaleur, faute de série SNBC publiée.
  - `scenario_personnes` : `baisseConsommationVoiture`, `baisseConsommationTransportsCollectifs`, `baisseFacteurBiocarburants`.
  - `scenario_marchandises` : `baisseConsommationPoidsLourdsThermiques`, `baisseConsommationPoidsLourdsElectriques`, `hausseIncorporationBiocarburants`, `baisseConsommationVoiture`.
  - `scenario_residentiel` et `scenario_agriculture` : `decarbonationGaz`.
  - `scenario_utcatf` : `chutePuitsForestierNationaleTonnesCo2eParAn` et `tonnesCo2eNouvellesForetsParAn`. Les nouvelles forêts, nationales dans le tableur (`SG UTCATF`, ligne 127), valent 0 : la SNBC3 n'en donne que les surfaces, pas un puits en tCO2e par an.

### Sécurité

- **zod `^4.6.6`** au lieu de `^4.6.5` : la 4.6.5 peut épuiser la mémoire en validant une collection trop grande dont la taille est contrainte (GHSA-mrhx-c7xc-m3w5, corrigée en 4.6.6). Aucun schéma de requête du paquet n'a de collection ; la plage empêche seulement d'installer la version vulnérable avec le paquet.

## 0.2.0 (2026-12-03)

### Ajouts

- `COMBINE_REQUEST_JSON_SCHEMA` : le schéma JSON de la requête de `createDefaultCombiner`, un `oneOf` sur les six scénarios, généré depuis le schéma qui la valide.
- `COMBINE_RESPONSE_JSON_SCHEMA` : le schéma JSON de la réponse du combineur (`CombinationEstimate`), avec les étapes des leviers et celles de la projection.

## 0.1.0 (2026-12-02)

Première version de `@incubateur-ademe/planet`. Elle reprend le paquet `ademe-planet` à sa version 0.4.2, désormais déprécié : même code et mêmes données, seul le nom change.

### Contenu

- **21 leviers de décarbonation** du tableur ADEME PlanET V1, pour une région, un département ou un EPCI : `createEstimator`, `createDefaultEstimator`. Chaque résultat donne la réduction en tCO2e par an, les hypothèses appliquées avec leur source et leur limite, les limites du levier et les jeux de données lus.
- **Solveur** : `createSolver` cherche la valeur d'un paramètre qui atteint une réduction cible. Il accepte une entrée de type inconnu et renvoie `invalid_request`, avec une issue par champ fautif, au lieu de lever une exception.
- **Six scénarios globaux** : `createCombiner`, `createDefaultCombiner`.
  - `scenario_dechets`, `scenario_marchandises`, `scenario_personnes` et `scenario_residentiel` enchaînent leurs leviers ; `scenario_agriculture` et `scenario_utcatf` les additionnent, comme le tableur.
  - Le bloc `projection` projette le résultat à une année d'horizon : population, emploi, densification de l'habitat, consommation des véhicules, biocarburants, mix électrique et gazier, sélection génétique, évolutions des sols, chute du puits forestier. Les séries nationales viennent de la SNBC3 (run 3) par défaut ; chacune peut être remplacée par une valeur saisie.
  - Chaque scénario détaille sa projection dans l'ordre des barres des figures 8-2 à 8-7 de la documentation fonctionnelle : `projection.steps`, `agricultureEvolution.steps` ou `structuralEvolution.steps`, avec `evolution`, `reduction` (positive quand les émissions baissent) et `cumulativeReduction`.
- **Schémas JSON** des requêtes et des réponses (`ESTIMATE_REQUEST_JSON_SCHEMA`, `SOLVE_REQUEST_JSON_SCHEMA`, etc.) et catalogue des leviers (`LEVERS_CATALOG`).

### Migrer depuis `ademe-planet`

**Depuis `ademe-planet` 0.4.2** : remplacer l'import, rien d'autre ne change.

```ts
import { createDefaultEstimator } from '@incubateur-ademe/planet'
```

**Depuis `ademe-planet` 0.4.0 ou 0.4.1** : remplacer l'import, et noter :

- `createSolver` renvoie `invalid_request` au lieu de lever une exception sur une entrée malformée ; une cible absente est signalée `required` (0.4.2).
- `augmentationOccupationVoiture` est borné à 5 places par voiture (au plus 2,57) et `augmentationOccupationBus` à 100 places par bus (au plus 9) ; une valeur saisie en pourcentage entier est refusée (0.4.1).
- `scenario_utcatf` liste ses leviers dans l'ordre de la figure 8-7 : `haies`, `produits_bois`, `pratiques_stockantes`, `occupation_des_sols` (0.4.1).

**Depuis `ademe-planet` 0.3.0 ou antérieur** : en plus de ce qui précède, les scénarios globaux sont nouveaux, et :

#### Changements cassants

- **Paramètres des leviers en français.** Tous les noms de paramètres changent ; l'ancien nom est refusé (`unknown_parameter`). Correspondance complète ci-dessous. Les messages d'erreur sont aussi en français.
- **Corse** : hors du périmètre de PlanET V1 (`territory_out_of_scope`).

#### Paramètres renommés (`ademe-planet` 0.3.0 → 0.4.0)

| Levier | `ademe-planet` 0.3.0 | `@incubateur-ademe/planet` |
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

#### Corrections de calcul (les résultats changent)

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
