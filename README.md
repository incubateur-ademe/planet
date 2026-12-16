# Méthode planET

Les formules du tableur ADEME PlanET V1 (21 leviers de décarbonation) sous forme de fonctions TypeScript. Une requête par levier, en retour les tonnes de CO2e évitées par an pour une région, un département ou un EPCI.

Les 21 leviers sont calculés à un niveau au moins.

Le paquet s'appelle `@incubateur-ademe/planet` sur npm (voir « Publier une version ») ; il remplace `ademe-planet`, déprécié, dont il reprend le code à la version 0.4.2 (voir `CHANGELOG.md` pour migrer). Node ≥ 24 et pnpm.

## Installation

```sh
pnpm add @incubateur-ademe/planet
```

## Utilisation

```ts
import { createDefaultEstimator } from '@incubateur-ademe/planet'

const estimate = createDefaultEstimator()
```

`createDefaultEstimator` lit les jeux de données livrés avec le paquet et accepte une requête de type inconnu : elle est validée avant tout calcul. Pour une autre source de données :

```ts
import { createCsvDataSource, createEstimator } from './src/index.ts'

const estimate = createEstimator(createCsvDataSource('./data'))
```

`estimate` est la seule fonction à appeler, pour tous les leviers. Elle renvoie un `Result` de `neverthrow` : jamais d'exception.

### Un levier sans territoire

```ts
const result = estimate({
  id: 'haies',
  parameters: { kilometresHaiesCreesParAn: '100' },
})
```

`result.value.reduction` vaut `'117'` (tCO2e par an).

### Un levier par territoire

```ts
const result = estimate({
  id: 'transport_marchandises_report_modal',
  territory: { level: 'region', code: '84' },
  parameters: { fractionRouteVersFerroviaire: '0.1', fractionRouteVersFluvial: '0.05' },
})
```

`result.value.reduction` vaut `'248249.26'`. `result.value.appliedAssumptions` liste les hypothèses appliquées, chacune avec sa valeur, sa source et sa limite. `result.value.status` vaut `no_open_question` (aucune question ouverte à ce niveau) ou `workaround` (niveau calculé par un contournement documenté dans `methodology.md`). `result.value.limits` liste les limites du levier (`limit`, `effect`), reprises du tableau « Limites » de son `methodology.md`. `result.value.datasets` liste les jeux de `data/` lus par le calcul, chacun avec sa source (périmètre compris), son millésime et sa date de récupération, tels que le manifeste les donne.

### Un niveau non calculé

```ts
const result = estimate({
  id: 'transport_marchandises_efficacite',
  territory: { level: 'epci', code: '200046977' },
  parameters: { fractionApplicationEcoconduite: '0.1', augmentationTauxChargement: '0.1' },
})
```

`result.error` vaut `{ kind: 'level_not_computed', lever: 'transport_marchandises_efficacite', level: 'epci' }`.

### Une requête invalide

```ts
const result = estimate({ id: 'haies', parameters: { kilometresHaiesCreesParAn: 'abc' } })
```

`result.error` vaut `{ kind: 'invalid_request', issues: [{ parameter: 'parameters.kilometresHaiesCreesParAn', code: 'not_a_decimal', message: 'doit être un nombre décimal, en texte ou en nombre, par exemple 0.25 ou "0.25"' }] }`.

### Combien faut-il de km de haies pour éviter 117 tCO2e ?

`solve` fait le trajet inverse de `estimate` : en entrée une quantité de CO2e à éviter, en sortie la valeur d'un paramètre du levier.

```ts
import { createDefaultEstimator, createSolver } from '@incubateur-ademe/planet'

const solve = createSolver(createDefaultEstimator())

const result = solve({
  request: { id: 'haies', parameters: {} },
  solveFor: 'kilometresHaiesCreesParAn',
  targetReductionTco2e: '117',
})
```

- `targetReductionTco2e` : les tCO2e par an à éviter, en texte décimal ou en nombre, au plus deux décimales utiles.
- `solveFor` : le paramètre du levier à trouver, l'inconnue. Les autres paramètres de `request` restent fixés ; la valeur déjà saisie pour `solveFor` est ignorée.
- `request` : le levier, le territoire s'il en faut un, et les autres paramètres.

`result.value.value` vaut `'100'` (km par an) et `result.value.estimate` est l'`Estimate` à cette valeur : sa `reduction` est la cible, arrondie à deux décimales. La valeur renvoyée est la plus courte (jusqu'à douze décimales) qui redonne la cible.

- Les paramètres cherchables d'un levier sont `solvableParameters` dans `LEVERS_CATALOG`. Un paramètre imbriqué s'écrit en chemin pointé : `solveFor: 'animaux.vachesLaitieres.fractionReductionEffectif'` pour `elevage_durable`, dont la requête doit déjà contenir l'espèce et ses `partsCiblesEffluents`. Les parts de lisier, la baisse entérique des volailles et les paramètres dont la réduction baisse quand ils augmentent n'y sont pas.
- Une cible hors d'atteinte donne `{ kind: 'unreachable_target', solveFor, minReduction, maxReduction }` : `minReduction` est la réduction à 0, `maxReduction` celle de la plus grande valeur que l'estimateur accepte (1 pour une fraction, moins quand les autres paramètres laissent moins de place : fractions liées d'un report modal ou des déchets).
- Une réduction qui baisse avec le paramètre, ou qui saute la cible, donne `{ kind: 'non_monotonic_parameter', solveFor }`. La croissance n'est vérifiée qu'entre 0 et 1.
- Une cible négative, qui n'est pas un décimal ou qui n'est ni un texte ni un nombre est une `invalid_request` dont l'issue porte `targetReductionTco2e`.
- `solve` rappelle `estimate` jusqu'à 300 fois : à réserver à un affichage ou à une recherche ponctuelle, pas à une boucle sur tous les territoires.

### Combiner plusieurs leviers d'un même scénario

`createDefaultCombiner` enchaîne plusieurs leviers dans l'ordre de la méthode : chaque levier s'applique sur ce qu'a laissé le précédent, pas sur l'état initial. Additionner les leviers un à un compterait deux fois les mêmes tonnes.

```ts
import { createDefaultCombiner } from '@incubateur-ademe/planet'

const combine = createDefaultCombiner()

const result = combine({
  id: 'scenario_dechets',
  territory: { level: 'region', code: '84' },
  parameters: {
    modeDeTraitement: {
      fractionStockageVersIncineration: 0.3,
      fractionStockageVersValorisationMatiere: 0.1,
      fractionIncinerationVersValorisationMatiere: 0.05,
    },
    sobriete: { fractionReduction: 0.1 },
    projection: { evolutionPopulation: 0.05 },
  },
})
```

- `CombinationRequestInput` est le type d'entrée des six scénarios : `const request: CombinationRequestInput = { id: 'scenario_dechets', … }` vérifie la requête avant son envoi à `combine`.
- `id` : le scénario. `scenario_residentiel` enchaîne `renovation`, `changementSystemeChauffage` puis `sobriete` sur la consommation par vecteur du territoire (région, département et EPCI) ; `projection` y applique la surface habitée, qui croise l'évolution de la population et la densification de l'habitat (`densificationResidents`, `densificationNouveauxArrivants`), saisies, à toutes les consommations, avec les paramètres des trois leviers résidentiels ; `anneeHorizon`, `decarbonationElectricite` (baisse du facteur à l'année d'horizon, de 0 à 1), `reductionFacteurChaleur` et `effetRebond` y ajoutent les baisses de facteur d'émission et la hausse de consommation saisies, et le mix gazier suit la SNBC3 ; `projection.steps` détaille l'effet de chacune, dans l'ordre de la figure 8-3 de la documentation. `scenario_utcatf` additionne `haies`, `produitsBois`, `pratiquesStockantes` et `occupationDesSols` (ordre de la figure 8-7), que le tableur dit sans interdépendance, comme `scenario_agriculture` ; `occupationDesSols.anneesHorizon` vaut `anneeHorizon − anneeReference` quand `projection` est présent (il peut alors être omis, et une autre valeur est refusée), et reste obligatoire sans projection ; la chute nationale du puits forestier suit la SNBC3, paramètre d'évolution nationale fixé par la méthode ; `projection` y ajoute `structuralEvolution` : les émissions à l'horizon (haies arrachées, artificialisation et sa limitation, zones humides, prairies, chute du puits forestier de la SNBC3), comparées à la réduction des leviers dans `netBalance`. Pour les personnes, les marchandises et le résidentiel, `emissionsHorsPerimetre` (tCO2e par an, facultatif, tirées de l'inventaire) est projeté dans `projection.projectedOutOfScopeEmissions` et `projection.projectedTotalEmissions` : avec la population pour le résidentiel ; pour les personnes et les marchandises, par type de véhicule comme le tableur, à partir de `emissionsHorsPerimetreParVehicule` (`voitures`, `deuxRoues`, `busCars` ; `vul`, `poidsLourds`, `nonRoutier`) ou d'un total réparti avec la clé nationale de la SNBC3. `scenario_agriculture` additionne `fertilisationAzotee`, `elevageDurable` et `batimentsMachinesAgricoles`, que le tableur dit sans interdépendance : `steps` donne la réduction de chaque levier seul, et `leverScopeEmissions` est absent. `projection` y ajoute `agricultureEvolution` : la sélection génétique (`selectionGenetique`, 0 à 0,05, région et département), appliquée aux émissions entériques restantes après les leviers, le mix gazier de la SNBC3 et les mix saisis (`decarbonationElectricite`, une baisse du facteur de 0 à 1 à l'année d'horizon, avec `anneeHorizon`, `reductionFacteurChaleur`), appliqués aux consommations restantes après `batimentsMachinesAgricoles` ; `totalReduction` les additionne à la réduction des leviers. `scenario_personnes` enchaîne `sobrieteDeplacements`, `reportModal`, `efficacite` puis `electrification` (région, département et EPCI) ; `projection` y applique l'évolution de la population, saisie, aux passagers.km, avec les paramètres des quatre leviers de transport de personnes ; `evolutionEmplois` avec `repartitionFluxDomicileTravail` (somme 1), `anneeHorizon` et `decarbonationElectricite` (baisse du facteur à l'année d'horizon) y ajoutent les évolutions saisies, et la consommation des véhicules et les biocarburants suivent la SNBC3, paramètres d'évolution nationale fixés par la méthode ; `projection.steps` en détaille l'effet, dans l'ordre de la figure 8-4 de la documentation ; `fractionFerroviaireTransportsCollectifs` se saisit une fois, au niveau de `parameters`, et non dans chaque bloc. `scenario_dechets` enchaîne `dechets_mode_de_traitement` puis `dechets_sobriete` ; `scenario_marchandises` enchaîne `sobrieteLogistique`, `reportModal`, `efficacite` puis `electrification` (région seulement), avec les paramètres des quatre leviers de transport de marchandises. `projection` s'y utilise comme pour les déchets, sur les t.km des trois modes ; `anneeHorizon` (2023 à 2050) y ajoute la baisse de consommation des poids lourds et l'incorporation de biocarburants de la SNBC3, paramètres d'évolution nationale fixés par la méthode, et la baisse de consommation des voitures thermiques que suivent les véhicules utilitaires légers hors périmètre ; `decarbonationElectricite` (baisse du facteur d'émission de l'électricité à l'année d'horizon, de 0 à 1) y ajoute le mix électrique saisi : la série de la SNBC, calculée par le CITEPA, n'est pas publiée ; `projection.steps` détaille l'effet de la population, de la consommation, du mix électrique et des biocarburants.
- Chaque bloc de `parameters` est facultatif ; un bloc absent laisse son levier inactif. Les champs d'un bloc sont ceux du levier du même nom, en français.
- `result.value.reduction` est la baisse en tCO2e par an après tous les leviers ; `result.value.steps` donne la contribution de chaque levier (`reduction`) et le cumul (`cumulativeReduction`) ; `result.value.leverScopeEmissions` est le point de départ, en tCO2e par an : les émissions à date du périmètre des leviers, avant tout levier, et non l'inventaire du territoire (`inventoryAtDate.emissions`).
- `inventaireADate` (facultatif, tous les scénarios) : l'inventaire territorial du secteur (documentation, 6.3), saisi en tCO2e par an, positif ou nul (`{ source: 'saisie', emissions: 1200000 }`), lu dans l'inventaire territorialisé du CITEPA de 2021 pour la région, le département ou l'EPCI (`{ source: 'citepa' }`), ou, pour un EPCI seulement, lu dans le bouquet des observatoires régionaux, dernière année publiée de 2021 à 2024 (`{ source: 'observatoires' }`, refusé à une autre échelle : `invalid_combination`). Si l'observatoire ne publie pas le secteur pour l'EPCI, la valeur vient du CITEPA et la réponse porte `fallback: true`. Aucune des deux sources ne sépare le transport : les personnes en reçoivent `partTransportPersonnes` (de 0 à 1, scénarios personnes et marchandises seulement), et par défaut leur part nationale dans les émissions du transport de la SNBC3 en 2023 (58,03 %) ; les marchandises, le reste. Un EPCI absent de l'inventaire de 2021 (et du bouquet) donne `missing_data`. La réponse ajoute `inventoryAtDate` : `source` (la source lue), `year`, `fallback`, `emissions`, la première colonne du graphique en cascade ; `outOfScopeEmissions`, l'inventaire moins `leverScopeEmissions` (la part calculée par les leviers), renvoyé tel quel même négatif, soit `emissions = leverScopeEmissions + outOfScopeEmissions`. Avec l'inventaire du CITEPA, le résidentiel compare à périmètre égal : le secteur Résidentiel du CITEPA ne compte pas l'électricité ni la chaleur des réseaux (secteur Energie) ; leurs émissions sont renvoyées dans `notInInventoryEmissions` et retirées de la part comparée, soit `emissions = leverScopeEmissions − notInInventoryEmissions + outOfScopeEmissions`. Avec `projection`, ce hors périmètre est projeté comme `emissionsHorsPerimetre` (répartition nationale par type de véhicule pour les personnes et les marchandises) ; pour les déchets, il reste constant (documentation, 8.3). `inventaireADate` et `emissionsHorsPerimetre` ou `emissionsHorsPerimetreParVehicule` s'excluent : `invalid_combination`. Pour l'agriculture, l'inventaire est saisi ou lu dans le CITEPA ; pour l'UTCATF, il est saisi seulement, avec son signe (négatif quand le territoire stocke). Leurs leviers ne renvoyant pas d'émissions de départ, `inventoryAtDate` donne `emissionsAfterLevers` (l'inventaire moins la somme des réductions) au lieu du hors périmètre.
- Le premier levier de la chaîne donne le résultat du levier seul ; les suivants retirent moins, parce qu'ils s'appliquent sur ce qui reste.
- `projection` est facultatif. `evolutionPopulation` est une variation relative de la population des sites de traitement : `0.05` pour une hausse de 5 %, `-0.05` pour une baisse de 5 %, au moins `-1`. Le résultat ajoute alors `projection` : `populationFactor` (`1.05`), `projectedEmissions` (les émissions du périmètre après les leviers et l'évolution) et `netReduction` (la baisse par rapport au départ, négative si les émissions augmentent). `reduction` et `steps` ne changent pas.
- `reduction`, `steps` et `leverScopeEmissions` sont à date ; `projection` est à l'horizon de l'utilisateur. `projection.horizonYear` (ou `structuralEvolution.horizonYear`, `agricultureEvolution.horizonYear`) donne l'année ; `anneeHorizon` est **obligatoire dans tout bloc `projection`** (2023 à 2050, par exemple `2030`, 2024 à 2050 pour l'UTCATF) : c'est l'année à laquelle se rapportent la population saisie et les séries lues ; la réponse la nomme.
- `projection.netReduction` est la baisse de `leverScopeEmissions` à `projectedEmissions` : elle est plus faible que `reduction` quand la population augmente (davantage d'émissions), et plus forte quand une baisse de consommation, de biocarburant ou de facteur électrique s'y ajoute.
- Les montants sont arrondis à deux décimales, chacun à partir de valeurs non arrondies : la somme des `steps` peut différer de `reduction` de 0,01.
- Sans `projection`, le résultat est une estimation à date : `limits` annonce qu'il ne projette ni la population ni les hypothèses nationales.
- Une requête invalide est une `invalid_request` dont les messages donnent un exemple de chaque forme valide.

## Règles de la requête

- `id` : l'identifiant du levier. `territory` : `{ level: 'region' | 'departement' | 'epci', code }`, absent pour `haies` et `pratiques_stockantes`.
- `territory.code` : texte (`'84'`, `'69'`, SIREN de l'EPCI `'200046977'`).
- Types et bornes des valeurs : voir « Types et bornes » plus bas.
- Un schéma refuse toute clé inconnue : `wasteReductionFraction` n'existe pas, `dechets_sobriete` prend `fractionReduction`, ou `fractionReductionStockage` et `fractionReductionIncineration` ensemble.
- `reduction` est un texte décimal en tCO2e par an, arrondi à deux décimales (demi supérieur), sans notation scientifique ni zéro final : `'11.7'`, `'0'`. Aucun type de `bignumber.js` n'est exposé.
- `level_not_computed`, `territory_out_of_scope` (la Corse : région 94, départements 2A et 2B et leurs EPCI, hors du périmètre de PlanET V1 selon la documentation fonctionnelle, 3.4), `missing_data` (territoire sans donnée, par exemple l'outre-mer) et `invalid_request` sont les erreurs de l'estimation. Les types sont exportés (`EstimationError`, `DataSourceError`).

## Catalogue, constantes et types

- `LEVERS_CATALOG` : un élément par levier, `{ id, territoryRequired, levels, parametersJsonSchema, solvableParameters }`. `levels` donne le statut de chaque niveau (`no_open_question`, `workaround` ou `not_computed`). `parametersJsonSchema` est le JSON Schema (brouillon 2020-12) des paramètres tel que l'accepte l'estimateur : un décimal est un texte au motif `^-?\d+(\.\d+)?$` ou un nombre, et la description du paramètre donne sa borne ; les bornes que le calcul contrôle ne sont pas dans le schéma. `solvableParameters` liste les paramètres que `solve` peut chercher.
- Chaque issue d'un `invalid_request` est `{ parameter, code, message }`. `code` est stable (`ISSUE_CODES` : `not_an_object`, `unknown_lever`, `unknown_parameter`, `required`, `invalid_type`, `not_a_decimal`, `out_of_range`, `invalid_combination`, `invalid_value`) ; `message` est un texte anglais, mélange de messages du paquet et de zod, à ne pas comparer.
- L'`Estimate` renvoyé est gelé (`Object.freeze`), `limits`, `datasets` et `appliedAssumptions` compris : il se passe tel quel à `JSON.stringify`, sans copie, et une modification lève une `TypeError`. Deux appels ne partagent aucun objet.
- `describeEstimationError(error)` : une phrase française pour n'importe quelle `EstimationError` ou erreur de `solve`, construite sur le `kind` et les `code` (jamais sur les `message`). Une issue d'`invalid_request` y est décrite par son paramètre et le texte de son code.
- `LEVELS` : les niveaux de territoire à l'exécution (`departement`, `epci`, `region`), avec le type `Level`. `SolveInput` est le type de l'entrée valide de `solve` ; `solve` accepte `unknown`, comme l'estimateur, valide `request`, `solveFor` (texte non vide) et `targetReductionTco2e`, et renvoie `invalid_request` avec une issue par champ fautif (`required`, `invalid_type`, `invalid_value`, `not_a_decimal`, `out_of_range`) : il ne lève jamais d'exception.
- `ESTIMATION_ERROR_KINDS`, `SOLVE_ERROR_KINDS` et `ESTIMATE_STATUSES` : les valeurs de `EstimationError['kind']`, de `SolveError['kind']` (les précédentes, plus `unreachable_target` et `non_monotonic_parameter`) et de `Estimate['status']`, avec les types `EstimationErrorKind`, `SolveErrorKind` et `EstimateStatus`.

### Schémas JSON

Six constantes JSON Schema (brouillon 2020-12, sans `$ref`, gelées) décrivent les entrées et les sorties, pour valider une requête HTTP ou générer une documentation OpenAPI sans dépendre de zod :

- `ESTIMATE_REQUEST_JSON_SCHEMA` : un `oneOf` sur les 21 leviers. `id` est une constante, `territory` est obligatoire ou refusé selon `territoryRequired`, `parameters` est le `parametersJsonSchema` du levier.
- `SOLVE_REQUEST_JSON_SCHEMA` : la même structure autour de `{ request, solveFor, targetReductionTco2e }`. `solveFor` est limité aux `solvableParameters` du levier, `targetReductionTco2e` est un texte décimal ou un nombre. Les paramètres obligatoires de `request` y sont facultatifs : `solve` contrôle ceux que l'inconnue ne remplace pas.
- `ESTIMATE_RESPONSE_JSON_SCHEMA` : `reduction` (texte décimal), `status`, `appliedAssumptions`, `limits`, `datasets`.
- `SOLUTION_JSON_SCHEMA` : `solveFor`, `value` (texte décimal), `estimate`.
- `COMBINE_REQUEST_JSON_SCHEMA` : la requête de `createDefaultCombiner`, un `oneOf` sur les six scénarios. `id` est une constante, `territory` est obligatoire, `parameters` décrit les blocs de leviers et le bloc `projection` du scénario.
- `COMBINE_RESPONSE_JSON_SCHEMA` : la réponse du combineur. `reduction`, `status`, `steps` (`lever`, `reduction`, `cumulativeReduction`), `appliedAssumptions`, `limits` et `datasets` sont toujours présents. Selon le scénario et la projection s'y ajoutent `leverScopeEmissions`, `inventoryAtDate`, `projection`, `structuralEvolution` (UTCATF) ou `agricultureEvolution` (agriculture), avec leurs `steps` de projection (`evolution`, `reduction`, `cumulativeReduction`).

Ils sont générés à l'exécution depuis les schémas qui valident la requête et la sortie (`requestSchema`, `LEVERS_CATALOG`, les schémas de réponse) : un levier ajouté s'y trouve sans seconde liste à tenir. Ils décrivent la forme, pas les contrôles croisés (parts de lisier qui font 100 %, niveau non calculé), qui restent à l'exécution. Les tests valident, pour chaque levier du catalogue, une requête acceptée par `estimate`, la sortie réelle de `estimate` et celle de `solve` ; pour chaque scénario, une requête acceptée par le combineur et sa réponse réelle, sans et avec projection. Un test de types vérifie que le schéma de la réponse décrit `CombinationEstimate`.

Une `Estimate` et une `Solution` sont des objets simples gelés (`Object.freeze`), faits de textes, tableaux et objets : `JSON.stringify` les sérialise tels quels. zod n'est pas exposé.

## Les leviers

Le détail d'un levier (formule, constantes sourcées, données, limites, cas de test) est dans son `src/levers/<dossier>/methodology.md`.

| `id` | Niveaux calculés |
|---|---|
| `batiments_machines_agricoles`, `reseaux_chaleur`, `dechets_mode_de_traitement`, `dechets_sobriete`, `produits_bois`, `fertilisation_azotee` | région, département, EPCI |
| `transport_personnes_sobriete_deplacements`, `transport_personnes_report_modal`, `transport_personnes_efficacite`, `transport_personnes_electrification` | région, département, EPCI |
| `elevage_durable` | région, département |
| `residentiel_sobriete`, `residentiel_changement_systeme_chauffage`, `residentiel_renovation` | région, département, EPCI (hors outre-mer) |
| `occupation_des_sols` | région, département, EPCI |
| `transport_marchandises_sobriete_logistique`, `transport_marchandises_report_modal`, `transport_marchandises_efficacite`, `transport_marchandises_electrification` | région |
| `haies`, `pratiques_stockantes` | sans territoire |

Tous les paramètres sont de la forme `parameters: { … }`. Une « fraction » va de 0 à 1 (`'0.1'` = 10 %). Un paramètre est obligatoire sauf mention « facultatif ».

## Référence des paramètres

### Types et bornes

Toute valeur numérique se passe en texte décimal (`'0.1'`, `'-2'`) ou en nombre fini. Sont refusés : l'écriture scientifique (`'1e2'`), la virgule (`'1,5'`), les espaces, le vide, `NaN` et `Infinity`. Le type d'un paramètre est l'un de ceux-ci :

| Type | Bornes | Exemple |
|---|---|---|
| fraction | de 0 à 1 inclus | `'0.1'` pour 10 % |
| variation relative | aucune (négative admise) | `'-0.1'` pour −10 % |
| variation relative positive | 0 ou plus, sans plafond | `'0.2'` pour +20 % |
| kilomètres | aucune (négatif admis) | `'100'` |
| tonnes.kilomètres | 0 ou plus | `'5000000'` |
| répartition | quatre fractions dont la somme vaut exactement 1 | voir l'élevage |

### Agriculture et bois

| `id` | Paramètre | Type | Sens |
|---|---|---|---|
| `batiments_machines_agricoles` | `fractionReductionElectricite`, `fractionReductionGazNaturel`, `fractionReductionProduitsPetroliers`, `fractionReductionChaleur` | fraction | baisse de chaque vecteur d'énergie. Les quatre sont obligatoires : un vecteur qu'on ne réduit pas se saisit à `'0'` |
| `fertilisation_azotee` | `fractionReductionAzote` | fraction | baisse de la masse d'azote livrée |
| `haies` | `kilometresHaiesCreesParAn` | kilomètres | haies créées par an ; négatif = arrachage net, réduction négative |
| `pratiques_stockantes` | `hectaresCulturesIntermediaires`, `hectaresEnherbementPermanentVigne`, `hectaresInterculturesHivernalesVigne`, `hectaresAgroforesterie`, `hectaresAllongementPrairiesTemporaires` | hectares, à partir de 0 | surface d'application de chaque pratique stockante. Les cinq sont obligatoires : une pratique non appliquée se saisit à `'0'` |
| `occupation_des_sols` | `hectaresBoisementParAn`, `hectaresZonesHumidesParAn`, `hectaresDesimpermeabilisationParAn`, `anneesHorizon` | hectares par an, années | rythmes d'afforestation (prairies), de développement de zones humides (prairies et cultures) et de désimperméabilisation (sols artificiels), non négatifs ; horizon de temps en années, strictement positif |
| `produits_bois` | `augmentationProductionBois` | variation relative | variation de la production de produits bois, une seule valeur pour le bois d'œuvre et le bois d'industrie ; une valeur supérieure à 1 est admise |

### Élevage durable

`parameters.animaux` associe à chaque type d'animal que la requête change un objet de trois champs. Au moins un type est obligatoire ; un type absent ne change pas et n'apporte rien.

| Champ | Type | Sens |
|---|---|---|
| `fractionReductionEffectif` | fraction | cheptel en moins (obligatoire) |
| `fractionReductionEmissionsEnteriques` | fraction | baisse du facteur de fermentation entérique (facultatif, `'0'` par défaut) |
| `partsCiblesEffluents` | répartition | répartition visée des déjections : `liquide` (lisier), `solide` (fumier), `paturage` (pâture), `methanisation` (méthanisation), chacune une fraction, somme exactement égale à 1 (obligatoire) |

Les onze types, avec la répartition actuelle supposée par le tableur (lisier / fumier / pâture, méthanisation à 0) :

| Type | Animal | Lisier | Fumier | Pâture | Lisier admis | Méthanisation admise |
|---|---|---|---|---|---|---|
| `vachesLaitieres` | vaches laitières | 41 % | 20 % | 39 % | oui | oui |
| `autresBovins` | autres bovins | 27 % | 30 % | 43 % | oui | oui |
| `truies` | truies | 88 % | 10 % | 2 % | oui | oui |
| `autresPorcins` | autres porcins | 93 % | 6 % | 1 % | oui | oui |
| `chevres` | caprins | 0 % | 88 % | 12 % | non | non |
| `ovins` | ovins | 0 % | 26 % | 74 % | non | non |
| `chevaux` | chevaux | 0 % | 42 % | 58 % | non | non |
| `mulesEtAnes` | mules et ânes | 0 % | 42 % | 58 % | non | non |
| `poulesPondeuses` | poules pondeuses | 3 % | 90 % | 7 % | oui | non |
| `pouletsDeChair` | poulets | 3 % | 90 % | 7 % | oui | non |
| `autresVolailles` | autres volailles | 3 % | 90 % | 7 % | oui | non |

Une répartition qui met du lisier sur un type « non », ou de la méthanisation hors bovins et porcins, est refusée.

```ts
const result = estimate({
  id: 'elevage_durable',
  territory: { level: 'region', code: '53' },
  parameters: {
    animaux: {
      vachesLaitieres: {
        fractionReductionEffectif: '0.1',
        fractionReductionEmissionsEnteriques: '0.05',
        partsCiblesEffluents: { liquide: '0.2', solide: '0.3', paturage: '0.4', methanisation: '0.1' },
      },
      ovins: {
        fractionReductionEffectif: '0.2',
        partsCiblesEffluents: { liquide: '0', solide: '0.26', paturage: '0.74', methanisation: '0' },
      },
    },
  },
})
```

`result.value.reduction` vaut `'747377.9'`. Un lisier sur des caprins donne `{ kind: 'invalid_request', issues: [{ parameter: 'parameters.animaux.chevres.partsCiblesEffluents.liquide', message: 'le lisier n’est pas un mode de gestion possible pour chevres : mettez liquide à 0' }] }`.

### Résidentiel et réseaux de chaleur

| `id` | Paramètre | Type | Sens |
|---|---|---|---|
| `residentiel_sobriete` | `fractionMenagesSobres` | fraction | ménages qui appliquent la sobriété |
| | `fractionReductionConsommation` | fraction | baisse de leur consommation, facultative : 12 % par défaut (documentation fonctionnelle, 7.2.4.2), annoncée dans `appliedAssumptions.consumptionReduction` |
| `residentiel_renovation` | `fractionParcRenove` | fraction | part du parc de logements rénovée (maisons et appartements d'avant 1971 ; la même pour tous) |
| | `fractionParcRenoveParType` | fractions | au lieu de `fractionParcRenove`, une part par type : `individuel`, `collectifPrive`, `collectifSocial` (au moins un ; un type absent n'est pas rénové) |
| `residentiel_changement_systeme_chauffage` | `fractionCibleElectricite`, `fractionCibleGazNaturel`, `fractionCibleFioul`, `fractionCibleBois`, `fractionCibleReseauChaleur` | fraction, facultatif | part cible de chaque vecteur dans l'énergie utile de chauffage et d'ECS ; une part non précisée garde sa proportion actuelle et partage ce que les autres laissent (sans aucune part, la cible est le mix actuel) ; les parts données ne dépassent pas 100 % ; les cinq données peuvent faire moins de 100 % pour modéliser l'autoconsommation (doc 8.2.5) ; le GPL n'est pas modifié |
| `reseaux_chaleur` | `fractionReductionFacteurEmission` | fraction | baisse du facteur d'émission des réseaux ; au-delà de 1 la requête est refusée |

### Transport de personnes

`fractionFerroviaireTransportsCollectifs` (fraction, facultatif) est la part du ferré dans le transport en commun. Sans lui, 82 % en Île-de-France et 24 % ailleurs, valeur renvoyée dans `appliedAssumptions.railShare`.

| `id` | Paramètre | Type | Sens |
|---|---|---|---|
| `transport_personnes_sobriete_deplacements` | `fractionReductionDistanceDomicileTravail` | fraction | baisse des distances domicile-travail (voiture et transport en commun) |
| | `fractionFerroviaireTransportsCollectifs` | fraction, facultatif | |
| `transport_personnes_report_modal` | `fractionVoitureVersTransportsCollectifs` | fraction | passagers.km en voiture reportés vers le transport en commun |
| | `fractionVoitureVersModesActifs` | fraction | passagers.km en voiture reportés vers les modes actifs ; la somme des deux reports depuis la voiture ne dépasse pas 1 |
| | `fractionTransportsCollectifsVersModesActifs` | fraction | passagers.km en transport en commun reportés vers les modes actifs |
| | `fractionFerroviaireTransportsCollectifs` | fraction, facultatif | |
| `transport_personnes_efficacite` | `fractionApplicationEcoconduiteVoiture`, `fractionApplicationEcoconduiteBus` | fraction | part d'application de l'écoconduite (voitures, bus et cars) |
| | `augmentationOccupationVoiture`, `augmentationOccupationBus` | variation relative positive | hausse du nombre de passagers par véhicule |
| | `fractionFerroviaireTransportsCollectifs` | fraction, facultatif | |
| `transport_personnes_electrification` | `fractionElectrificationVoiture` | fraction | parc de voitures à électrifier ; plafonnée à la part thermique du parc, valeur renvoyée dans `appliedAssumptions` quand le plafond joue |
| | `fractionElectrificationBus` | fraction | idem pour le parc de bus et cars |
| | `fractionFerroviaireTransportsCollectifs` | fraction, facultatif | |

### Transport de marchandises

| `id` | Paramètre | Type | Sens |
|---|---|---|---|
| `transport_marchandises_sobriete_logistique` | `fractionReductionTransportRoutier` | fraction | baisse des tonnes.kilomètres routières |
| `transport_marchandises_report_modal` | `fractionRouteVersFerroviaire`, `fractionRouteVersFluvial` | fraction | t.km routières reportées vers le ferroviaire et le fluvial ; la somme ne dépasse pas 1 |
| | `tonnesKilometresCyclologistique` | tonnes.kilomètres, facultatif | t.km reportées vers la cyclologistique (`'0'` par défaut) |
| `transport_marchandises_efficacite` | `fractionApplicationEcoconduite` | fraction | part d'application de l'écoconduite |
| | `augmentationTauxChargement` | variation relative positive | hausse du chargement |
| `transport_marchandises_electrification` | `fractionParcElectrifieSupplementaire` | fraction | points de parc de poids lourds électrifiés en plus ; plafonnée à la part thermique du parc de la région |

### Déchets

| `id` | Paramètre | Type | Sens |
|---|---|---|---|
| `dechets_mode_de_traitement` | `fractionStockageVersIncineration` | fraction | tonnes stockées envoyées vers l'incinération |
| | `fractionStockageVersValorisationMatiere` | fraction | tonnes stockées envoyées vers la valorisation ; la somme des deux ne dépasse pas 1 |
| | `fractionIncinerationVersValorisationMatiere` | fraction | tonnes incinérées avec récupération envoyées vers la valorisation |
| `dechets_sobriete` | `fractionReduction` | fraction | baisse commune des tonnes stockées et incinérées avec récupération ; exclusive des deux suivantes |
| | `fractionReductionStockage` | fraction | baisse des tonnes stockées, avec la suivante |
| | `fractionReductionIncineration` | fraction | baisse des tonnes incinérées avec récupération, avec la précédente |

## Commandes

| Commande | Rôle |
|---|---|
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | ESLint, dont les règles de calcul scientifique et de couches |
| `pnpm test:coverage` | vitest, seuil de 100 % sur `src/` |
| `pnpm build` | `dist/` |
| `pnpm build:data:<jeu>` | reconstruit un jeu de `data/` depuis ses sources versionnées |

## Pour aller plus loin

- `AGENTS.md` : l'architecture, les règles de code et comment ajouter un levier.
- `docs/methodology/` : conventions de calcul, hypothèses nommées, corrections de formule, `points-a-arbitrer.md` (état de chaque levier par niveau, ce qui débloquerait les niveaux non calculés et ce qui affinerait les calculs).

## Publier une version

1. Monter `version` dans `package.json` (semver) et merger sur `main`.
2. Poser le tag correspondant sur le commit de fusion de cette version, sur `main`, et le pousser : `git tag -a v0.1.1 -m "@incubateur-ademe/planet 0.1.1" <commit> && git push origin v0.1.1`. Vérifier avant que `package.json` y porte bien cette version.
3. Le workflow `publish` vérifie que le tag égale la version, rejoue typecheck, lint et tests, puis publie sur npm par trusted publishing (OIDC, avec provenance). `dist/` est compilé à la publication (`prepack`) et n'est jamais versionné.

Première publication : un Trusted Publisher se déclare sur npmjs.com, dans les paramètres d'un paquet existant (GitHub Actions, repo `incubateur-ademe/planet`, workflow `publish.yml`). Le paquet doit exister avant : la première version (0.1.0) se publie une fois à la main depuis son tag (`npm login`, puis `npm publish --provenance=false`, la provenance n'étant générée que depuis GitHub Actions), puis tout passe par les tags. Le compte qui publie doit être membre de l'org npm `incubateur-ademe`.

## Licence

Le code est sous licence MIT (voir `LICENSE`). Les jeux de `data/` sont des extraits de sources tierces et gardent la licence de leur producteur : voir `data/LICENSES.md` (vérifié sur les pages des producteurs le 2026-11-24, repris le 2026-12-16 ; deux jeux restent bloquants (France Chaleur Urbaine, UNIFA) et plusieurs sont à clarifier avant toute publication). Le détail par scénario, par étape et par levier, avec ce que prévoyaient la documentation et le tableur, est dans `docs/sources-par-scenario.md` (et `docs/sources-par-scenario.csv` pour un tableur), généré par `pnpm build:sources`.
