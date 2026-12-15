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
| Personnes | population, emploi avec flux, consommation, biocarburants et mix électrique saisis | séries nationales par défaut, répartition des flux par mode ; hors périmètre par type de véhicule, saisi ou réparti avec la clé nationale |
| Agriculture | mix électrique et réseaux de chaleur saisis, mix gazier et sélection génétique SNBC3 par défaut, comme la feuille `SG Agriculture` | mix électrique par défaut |
| UTCATF | rythmes saisis et chute du puits forestier de la SNBC3 | nouvelles forêts en tCO2e par an, zones humides vers cultures |
| Résidentiel | population, densification de l'habitat, mix électrique et gazier, réseaux de chaleur et effet rebond saisis | séries nationales par défaut, bâtiments neufs, hors périmètre |

**À challenger** : l'UTCATF et l'agriculture ne livrent que des réductions de leviers, sans les évolutions structurelles qui peuvent les dépasser (la chute du puits forestier national, par exemple). Un résultat sans ces évolutions peut donner une image trop favorable.

## 2. Données absentes ou à confirmer

| Donnée | État | Conséquence |
|---|---|---|
| Série de décarbonation de l'électricité | calculée par le CITEPA sur le mix de la SNBC, non publiée | saisie de la baisse à l'année d'horizon, sans défaut ; à demander à l'ADEME ou à la DGEC |
| Série du mix gazier (part de biogaz) | PPE/SNBC, non intégrée | agriculture et résidentiel : baisse du facteur du gaz saisie |
| Projection de population de l'Insee | absente du paquet | population saisie partout |
| Flux domicile-travail par catégorie | absents | pas de projection du transport de personnes |
| Licence des hypothèses SNBC3 | le jeu publié sur data.gouv.fr (« Scénarios prospectifs énergie-climat-air », Ministère de la Transition écologique) est sous Licence Ouverte 2.0, mais ses fichiers sont l'AMS 2024 à l'horizon 2030 et l'AME 2024 ; le fichier `SNBC3_Hypotheses_AMS_Run3.xlsx` utilisé (jusqu'en 2050) a des valeurs différentes et aucune licence affichée | le jeu `snbc3-poids-lourds` est livré sans licence confirmée |
| Hypothèses SNBC3 des voitures et des bus | présentes dans le fichier, non intégrées | projection des personnes impossible aujourd'hui |

## 3. Choix de conception à valider

| # | Choix | Où |
|---|---|---|
| 1 | Marchandises : la cyclo-logistique est retranchée de la base des reports, sans crédit, comme l'Équation 17 de la documentation (p. 64) ; les formes dessinées du scénario global ne la listent pas. Risque faible : le paquet suit la documentation | `scenario-marchandises.md`, choix 4 |
| 2 | Marchandises : le ratio du diesel s'applique au facteur thermique, celui de l'électrique au facteur électrique. Le scénario global pondère le ratio de chaque motorisation (diesel, gaz, électrique) par les parts du parc **après les leviers** (« Part TRM diesel future »), pas par les parts SNBC3 : l'écart se limite au gaz et à l'hydrogène (moins de 3 % du parc en 2030), traités avec le thermique et l'électrique | choix 9 |
| 3 | Marchandises : la « part actuelle » de biocarburant est la part de 2023 de la SNBC3 (8,6 %), appliquée au facteur thermique des données de 2024 | choix 9 |
| 4 | Marchandises : décarbonation de l'électricité saisie à l'année d'horizon, sans série | choix 10 |
| 5 | Personnes : un seul pourcentage de réduction des déplacements pour tous les modes. La documentation (7.3.2.1) dit « réduire au global la distance domicile-travail parcourue tous modes de transports confondus » : un seul paramètre, que les formes du scénario global appliquent à chaque mode. Seuls les deux-roues manquent (hors périmètre) | `scenario-personnes.md`, choix 4 |
| 6 | Personnes : la part ferroviaire est saisie une fois pour le scénario | choix 3 |
| 7 | Résidentiel : les parts cibles du changement de système laissées libres sont résolues après la rénovation | `scenario-residentiel.md`, choix 3 |
| 8 | Un bloc de levier absent laisse le levier inactif ; sans bloc, la réduction est nulle | tous |
| 9 | Agriculture et UTCATF : somme des réductions arrondies à deux décimales, sans émissions de départ | `scenario-agriculture.md`, `scenario-utcatf.md` |
| 10 | Les hypothèses appliquées de plusieurs leviers sont réunies ; deux leviers qui annoncent la même clé s'écrasent (agriculture et UTCATF) ; le résidentiel renomme `nationalHeatingShares` de la rénovation | `combine-scenario-residentiel.ts` |
| 11 | L'ordre des leviers est celui des figures et tableaux du tableur, quelle que soit la place des blocs dans la requête | tous |

## 4. Contrat d'API

- **Paramètres** : tous les leviers des six scénarios sont en français. Les messages d'erreur de validation sont en français, avec un exemple. Les détails techniques des erreurs de données (`invalid_dataset`, `missing_data`) restent en anglais.
- **`reduction` et `projection` ne sont pas comparables** : l'un est à date, l'autre à l'horizon. `projection.horizonYear` n'existe que pour les marchandises ; le scénario Déchets ne nomme pas son horizon.
- **`leverScopeEmissions` est facultatif** : absent pour l'agriculture et l'UTCATF.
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
2. Répondu en lisant les formes du tableur : le ratio de chaque motorisation est pondéré par les parts du parc après les leviers ; l'écart avec le paquet ne porte que sur le gaz et l'hydrogène. Intégrer le ratio du gaz serait la seule suite utile.
3. Répondu : l'Équation 17 de la documentation retranche la cyclo-logistique de la base des reports ; le paquet la suit.
4. Répondu : un seul paramètre global (documentation 7.3.2.1) ; rien à changer sauf les deux-roues.
5. Faut-il migrer les paramètres des leviers agricoles, UTCATF et résidentiels en français avant publication ? Environ 24 paramètres simples et l'élevage durable, dont les types d'animaux sont imbriqués ; une migration après publication serait un changement cassant.
6. Le fichier `SNBC3_Hypotheses_AMS_Run3.xlsx` est-il sous Licence Ouverte comme le jeu publié sur data.gouv.fr ? À demander à la DGEC.

## 7. Ce qu'on a vérifié en creusant

- **Série d'électricité** : le fichier SNBC3 donne les émissions de la production d'électricité (SECTEN 2026, projections DGEC : 9,71 MtCO2e en 2024, 5,53 en 2030, 4,90 en 2035, 1,92 en 2040, 0,93 en 2045, 0,07 en 2050) et la consommation intérieure totale (435, 554, 620, 686, 757 et 818 TWh de 2023 à 2050). Leur rapport donne une intensité **directe** d'environ 22, 10, 8, 2,8, 1,2 et 0,1 g/kWh, soit des baisses de 55 %, 65 %, 87 %, 94 % et 99,6 % par rapport à 2024. Ce n'est pas un défaut acceptable : le facteur de PlanET (0,0350 kgCO2e/kWh) est surtout amont, et le plancher du cycle de vie du nucléaire et des renouvelables n'est pas dans les émissions directes. La baisse serait surestimée.
- **Fichier de test de Hauts-de-France** : sa feuille `proj prod élec` donne la production par filière de 2023 à 2035 (interpolée linéairement entre 2023, 2030 et 2035), mais son « intensité carbone » est une constante de 0,035 pour toutes les années, sans facteur pour le thermique fossile : elle ne donne pas de trajectoire. Une première version de la discussion la présentait à tort comme une source possible.
