# Scénario UTCATF : combinaison des leviers

Identifiant : `scenario_utcatf`. Niveaux : région, département et EPCI. Estimation à date, avec les évolutions structurelles en option.

## Principe

La feuille `SG UTCATF` du tableur dit : « Les leviers du secteur UTCATF n'ont aucune interdépendance, ainsi la combinaison des leviers est une simple somme. » Le scénario somme les réductions de `haies`, `produits_bois`, `pratiques_stockantes` et `occupation_des_sols`, dans l'ordre des barres de la figure 8-7 de la documentation. Chaque étape de `steps` est la réduction du levier seul. Comme pour l'agriculture, aucun état n'est enchaîné et les émissions de départ ne sont pas renvoyées.

## Évolutions structurelles (en option)

Le bloc `projection` ajoute au résultat `structuralEvolution`, les émissions des tendances que la documentation (8.2.7) et la feuille `SG UTCATF` modélisent à côté des leviers. Elles sont annoncées **à l'horizon, en tCO2e par an**, et comparées à la réduction des leviers (à date) :

```
émissions = rythme (ha ou km par an) × (anneeHorizon − anneeReference) × facteur moyen du territoire
netBalance = reduction des leviers − netEmissions
```

| Composante | Entrée (saisie) | Facteur |
|---|---|---|
| `hedgeRemoval` | `kilometresHaiesArrachesParAn` | 100 tC par km × 44/12, émis linéairement sur 20 ans : `km/an × 100 × 44/12 ÷ 20`, une année d'arrachage, comme la feuille `SG UTCATF` |
| `artificialisation` | `hectaresArtificialisesParAn` | flux ALDO des cultures, prairies et forêts vers les sols artificiels imperméabilisés, pondéré par leurs surfaces |
| `artificialisationAvoided` | `hectaresArtificialisationEviteeParAn` | le même facteur, en émissions évitées (négatif) |
| `wetlandDestruction` | `hectaresZonesHumidesDetruitesParAn` | flux ALDO des zones humides vers les prairies, pondéré par les surfaces de prairie ÷ le total des surfaces de prairie et de culture, comme la feuille `SG UTCATF` |
| `grasslandConversion` | `hectaresPrairiesRetourneesParAn` | flux ALDO des prairies vers les cultures, pondéré par les surfaces de prairie |
| `grasslandPreservation` | `hectaresPrairiesPreserveesParAn` | le même facteur, en émissions évitées (négatif) |
| `forestSinkDecline` | aucune : SNBC3 ; `tonnesCo2eNouvellesForetsParAn` facultatif | chute nette du puits ramenée au territoire, × années, comme la feuille `SG UTCATF` |

`anneeHorizon` est requise (2024 à 2050) ; `anneeReference` vaut 2024 par défaut. Les rythmes non saisis valent 0.

**Chute nationale fixée par la méthode** : la chute du puits forestier national est un paramètre d'évolution nationale (feuille `SG UTCATF`, ligne 125 ; feuille `Scénario global structure`, A54) : elle vient de la SNBC3 et ne se saisit pas ; `chutePuitsForestierNationaleTonnesCo2eParAn` est refusé depuis la 0.3.0. Les nouvelles forêts, aussi nationales dans le tableur (ligne 127), restent saisissables dans `tonnesCo2eNouvellesForetsParAn`, car la SNBC3 en donne les surfaces et pas un puits en tCO2e par an ; elles valent 0 sinon. Cas de test à une région : 1 000 000 t de nouvelles forêts × 60 ÷ 6 000 000 × 6 ans = 60 tCO2e de chute en moins.

**Chute du puits forestier** : `(puits de l'horizon − puits de la référence) − (hausse des prélèvements) − nouvelles forêts`, en MtCO2 convertis en tonnes, multipliée par la part de forêt du territoire dans la forêt nationale, puis par (année d'horizon − année de référence), comme la feuille `SG UTCATF`. Le puits est celui des « Forêts (hors sols) » de la feuille UTCATF des hypothèses SNBC3 (jeu `snbc3-foret`, 13 lignes), interpolé entre deux années données. La hausse des prélèvements est déduite parce que le levier `produits_bois` la compte déjà (feuille `SG UTCATF`, lignes 125 à 127). La forêt nationale est la somme des forêts ALDO des 13 régions.

Cas de test chiffré (fixture à une région) : 6 ans, 100 ha de culture, 40 ha de prairie, 60 ha de forêt, facteur d'artificialisation 112,5 tCO2e/ha : 5 ha/an artificialisés donnent 3 375 tCO2e ; 10 km/an de haies arrachés, 183,33 ; un puits de −64 à −35 Mt avec des prélèvements de 80 à 85 Mt sur 60 ha de forêt nationale de 6 000 000 ha, 240 tCO2e par an × 6 = 1 440 tCO2e. Valeurs recalculées de façon indépendante.

Région 84, données livrées, horizon 2030 : la chute du puits forestier, 22,77 MtCO2e sur 6 ans (3,80 par an), dépasse largement les réductions des leviers de l'exemple (179 070 tCO2e) : `netBalance` est négatif. C'est l'enseignement principal du tableur sur ce secteur.

`structuralEvolution.steps` détaille l'évolution comme les barres de la figure 8-7 de la documentation, dans cet ordre : `hedge_removal` (haies arrachées), `forest_sink_decline` (chute du puits forestier, toujours, la SNBC3 par défaut), `artificialisation`, `artificialisation_limitation`, `grassland_conversion` (prairies retournées), `grassland_preservation` (limitation du retournement), `wetland_destruction` (zones humides). Seules les tendances saisies apparaissent. Chaque étape donne `reduction`, l'opposé de l'émission (une émission est une réduction négative, une limitation une réduction positive), et `cumulativeReduction` ; la dernière vaut `− netEmissions`. Les tendances sont indépendantes : l'ordre ne change pas leurs montants. La barre « Limitation destruction ZH » de la figure n'a pas d'étape : la limitation n'est pas modélisée (décision du 2026-12-02).

## Inventaire à date (en option)

`inventaireADate` donne la première colonne du graphique en cascade : le solde net de l'UTCATF du territoire, saisi avec son signe (`{ source: 'saisie', emissions: -500000 }`, négatif quand le territoire stocke). Ni le CITEPA (son fichier n'a pas l'UTCATF) ni le bouquet des observatoires (aucun indicateur UTCATF) ne le publient : ces sources sont refusées.

Comme pour l'agriculture, les leviers ne renvoient pas d'émissions de départ : la réponse ajoute `inventoryAtDate` (`source`, `emissions`, `emissionsAfterLevers`), où `emissionsAfterLevers` est l'inventaire moins la somme des réductions, plus bas que l'inventaire puisque les leviers augmentent le stockage (décidé le 2026-12-15). Cas de test : −500 000 tCO2e saisis, moins la réduction du levier haies.

## Particularités

- `haies` et `pratiques_stockantes` ne dépendent pas du territoire : leurs paramètres sont des quantités absolues (kilomètres de haies, hectares). Le territoire du scénario ne sert qu'à `occupation_des_sols` et `produits_bois`.
- Les niveaux ne sont vérifiés que pour les leviers demandés.
- Les hypothèses appliquées des leviers sont réunies ; si deux leviers annoncent la même clé, la valeur du dernier l'emporte.

## Limites

- Sans bloc `projection`, estimation à date : aucune évolution structurelle.
- **Sol artificialisé** lu comme « sols artificiels imperméabilisés » (ALDO en a trois types) : choix conservateur, non validé.
- **Zones humides vers cultures** : ALDO n'a pas cette conversion, que la feuille `SG UTCATF` pondère par la surface de culture ; sa part compte 0 et la surface de culture reste au dénominateur : la destruction est sous-estimée (région 84, 2 ha par an de 2024 à 2030 : 1 162 tCO2e, contre 1 939 en ne divisant que par les prairies).
- **Arrachage des haies** : la doc (7.7 et 8.2.7) demande le flux annuel et une linéarisation sur 20 ans. La forme dessinée de la feuille `SG UTCATF` donne `rythme × FE × 44/12 × facteur à 20 ans ÷ 20`, **sans** années : c'est le flux d'une seule année d'arrachage. Le paquet suit le tableur (décision du 2026-12-02) : l'arrachage n'est pas multiplié par les années, alors que les autres tendances le sont. Le facteur à 20 ans (ligne 124) n'a pas de valeur écrite : 100 % retenu. Les km arrachés ne doivent pas être déjà déduits des km nets du levier `haies` (double compte).
- **Nouvelles forêts** : 0 sauf saisie ; la SNBC3 en donne les surfaces (kha par an), pas un puits en tCO2e par an.
- **Puits forestier multiplié par les années** : comme la feuille `SG UTCATF` (décision du 2026-12-02), la chute du puits, nouvelles forêts déduites, est multipliée par (année cible − année de référence). La documentation (8.2.7) l'exprime « directement en CO2/an », et l'écart de niveau de la SNBC3 entre les deux années est déjà une évolution cumulée : le résultat est un cumul qui peut compter deux fois l'évolution (région 84, 2024 à 2030 : 22,77 MtCO2e contre 3,80 en flux annuel).
- **Forêt nationale** : somme des forêts ALDO des régions métropolitaines, pas la surface SNBC3 (18 460 à 19 469 kha), pour garder la même source que le territoire.
- Quatre facteurs d'artificialisation (biomasse forestière) sont des moyennes pondérées par jeu de facteurs au niveau département et région.
- Le tableur linéarise le bilan sur 20 ans (part du stock atteint par le réservoir) ; le levier `occupation_des_sols` porte son horizon, `anneesHorizon`, qui est la durée de la projection : avec `projection`, il vaut `anneeHorizon − anneeReference` (2024 par défaut) et peut être omis ; saisi avec une autre valeur, il est refusé (`invalid_combination`, avec la valeur attendue) ; sans `projection`, il reste obligatoire (`required`).
- Les limites de chaque levier demandé s'appliquent aussi.
