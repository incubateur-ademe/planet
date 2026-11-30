# Rapport des limites des scénarios globaux

État au 2026-11-30. Six scénarios sont exposés par `createCombiner` : `scenario_dechets`, `scenario_marchandises`, `scenario_personnes`, `scenario_agriculture`, `scenario_utcatf` et `scenario_residentiel`. Ce rapport liste ce qui est à challenger, du plus lourd au plus léger. Le détail de chaque scénario est dans `docs/methodology/scenario-<secteur>.md` et `points-a-arbitrer.md`.

## 0. Ce qui n'a pas été vérifié

- **Aucun résultat de scénario n'a été comparé aux sorties du tableur.** Les feuilles `SG …` du tableur n'ont pas de formules en cellules : les formules sont des formes dessinées, lues à la main. Les valeurs de référence des tests (déchets, marchandises, personnes, résidentiel) sont recalculées de façon indépendante du code, avec les formules lues dans ces formes, pas avec le tableur.
- **À faire pour trancher** : faire tourner la feuille `SG` de chaque secteur avec les mêmes entrées qu'un cas de test et comparer, au minimum sur un cas par scénario.

## 1. Les projections sont incomplètes

| Scénario | Projection livrée | Ce qui manque |
|---|---|---|
| Déchets | population saisie | facteurs d'émission des sites, déchets hors ménagers, eaux usées, méthane |
| Marchandises | population saisie, consommation et biocarburants (SNBC3), mix électrique saisi | transport non routier (hors périmètre), pondération par motorisation |
| Personnes | aucune | population et emploi par catégorie de flux (résidents, extérieurs, frontaliers), consommation, biocarburants, mix électrique |
| Agriculture | aucune | mix électrique, mix gazier, réseau de chaleur, sélection génétique (facteur méthane) |
| UTCATF | aucune | arrachage des haies, artificialisation, zones humides, prairies, chute du puits forestier |
| Résidentiel | aucune | surface habitée, mix électrique et gazier, réseaux de chaleur, effet rebond |

**À challenger** : l'UTCATF et l'agriculture ne livrent que des réductions de leviers, sans les évolutions structurelles qui peuvent les dépasser (la chute du puits forestier national, par exemple). Un résultat sans ces évolutions peut donner une image trop favorable.

## 2. Données absentes ou à confirmer

| Donnée | État | Conséquence |
|---|---|---|
| Série de décarbonation de l'électricité | calculée par le CITEPA sur le mix de la SNBC, non publiée | saisie obligatoire des cinq années 2030 à 2050, sans défaut ; à demander à l'ADEME ou à la DGEC |
| Série du mix gazier (part de biogaz) | PPE/SNBC, non intégrée | agriculture et résidentiel sans évolution du facteur du gaz |
| Projection de population de l'Insee | absente du paquet | population saisie partout |
| Flux domicile-travail par catégorie | absents | pas de projection du transport de personnes |
| Licence des hypothèses SNBC3 (fichier du ministère) | aucune mention | le jeu `snbc3-poids-lourds` est livré sans licence confirmée |
| Hypothèses SNBC3 des voitures et des bus | présentes dans le fichier, non intégrées | projection des personnes impossible aujourd'hui |

## 3. Choix de conception à valider

| # | Choix | Où |
|---|---|---|
| 1 | Marchandises : la cyclo-logistique est retranchée de la route au report modal, sans crédit ; le tableau de combinaison du tableur ne la liste pas | `scenario-marchandises.md`, choix 4 |
| 2 | Marchandises : le ratio du diesel s'applique au facteur thermique, celui de l'électrique au facteur électrique, sans pondération par motorisation (le gaz et l'hydrogène pèsent moins de 3 % du parc en 2030) | choix 9 |
| 3 | Marchandises : la « part actuelle » de biocarburant est la part de 2023 de la SNBC3 (8,6 %), appliquée au facteur thermique des données de 2024 | choix 9 |
| 4 | Marchandises : décarbonation de l'électricité interpolée linéairement et nulle en 2023 | choix 10 |
| 5 | Personnes : un seul pourcentage de réduction des déplacements pour la voiture et le transport collectif ; le tableur en a un par mode, deux-roues compris | `scenario-personnes.md`, choix 4 |
| 6 | Personnes : la part ferroviaire est saisie une fois pour le scénario | choix 3 |
| 7 | Résidentiel : les parts cibles du changement de système laissées libres sont résolues après la rénovation | `scenario-residentiel.md`, choix 3 |
| 8 | Un bloc de levier absent laisse le levier inactif ; sans bloc, la réduction est nulle | tous |
| 9 | Agriculture et UTCATF : somme des réductions arrondies à deux décimales, sans émissions de départ | `scenario-agriculture.md`, `scenario-utcatf.md` |
| 10 | Les hypothèses appliquées de plusieurs leviers sont réunies ; deux leviers qui annoncent la même clé s'écrasent (agriculture et UTCATF) ; le résidentiel renomme `nationalHeatingShares` de la rénovation | `combine-scenario-residentiel.ts` |
| 11 | L'ordre des leviers est celui des figures et tableaux du tableur, quelle que soit la place des blocs dans la requête | tous |

## 4. Contrat d'API

- **Paramètres encore en anglais** : agriculture (`nitrogenReductionFraction`, `animals.dairyCows`, `electricityReductionFraction`…), UTCATF (`hedgeKmCreatedPerYear`, `afforestationHectaresPerYear`…) et résidentiel (`renovatedParcFraction`, `targetElectricityShareFraction`…). Déchets, marchandises et personnes sont en français.
- **`reduction` et `projection` ne sont pas comparables** : l'un est à date, l'autre à l'horizon. `projection.horizonYear` n'existe que pour les marchandises ; le scénario Déchets ne nomme pas son horizon.
- **`baselineEmissions` est facultatif** : absent pour l'agriculture et l'UTCATF.
- **Écart d'arrondi de 0,01** possible entre la somme des `steps` et `reduction`.
- **Réponse lourde** : `limits` et `appliedAssumptions` pèsent plus que les chiffres, avec des doublons de sens entre limites de leviers (« Cyclologistique » et « Cyclologistique sans effet positif »).
- **Types d'entrée non exportés** : un consommateur TypeScript passe par `unknown`.
- **Marchandises : région seulement** ; élevage durable : pas d'EPCI.

## 5. Particularités sectorielles

- **Personnes** : domicile-travail de moins de 100 km, voiture et transport collectif ; deux-roues motorisés hors périmètre (1,4 % des passagers.km).
- **Résidentiel** : le bois est absent des données (consommation de départ nulle) ; la part nationale du chauffage s'applique à chaque territoire ; une cible plus émettrice donne une réduction négative sans plancher.
- **Agriculture** : le hors périmètre (rizières, chaulage, brûlage de résidus, environ 13 %) est constant.
- **UTCATF** : `haies` et `pratiques_stockantes` ne dépendent pas du territoire ; le bilan sur 20 ans est linéarisé par le levier `occupation_des_sols`.
- **Déchets** : tonnes traitées sur le territoire, non produites par lui.

## 6. Questions à poser

1. Peut-on obtenir la série CITEPA (contenu carbone de l'électricité par année, mix SNBC) pour proposer un défaut ?
2. Le tableur applique-t-il vraiment le ratio de consommation de chaque motorisation pondéré par le parc ? Si oui, faut-il intégrer les parts du parc SNBC3 ?
3. La cyclo-logistique doit-elle figurer dans la chaîne des marchandises ?
4. Faut-il un pourcentage de réduction des déplacements par mode dans le scénario Personnes ?
5. Faut-il migrer les paramètres des leviers agricoles, UTCATF et résidentiels en français avant publication ?
6. La licence de la SNBC3 permet-elle de livrer les séries dans le paquet ?
