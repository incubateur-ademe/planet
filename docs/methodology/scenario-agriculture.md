# Scénario Agriculture : combinaison des leviers

Identifiant : `scenario_agriculture`. Niveaux : ceux des leviers demandés (région, département et EPCI, sauf `elevage_durable` qui n'est pas calculé à l'EPCI). Estimation à date, avec les évolutions structurelles saisies en option.

## Principe

La feuille `SG Agriculture` du tableur dit : « La méthode ne considère pas d'interdépendance entre les leviers. Donc la combinaison des leviers est une somme. » Le scénario somme donc les réductions de `fertilisation_azotee`, `elevage_durable` et `batiments_machines_agricoles`. Chaque étape de `steps` est la réduction du levier seul, et `cumulativeReduction` le cumul dans l'ordre de la réponse.

Contrairement à Déchets, Marchandises et Personnes, aucun état n'est enchaîné : le résultat du scénario est la somme des résultats des estimations seules, chacun arrondi à deux décimales avant la somme.

## Particularités

- Les émissions de départ (`baselineEmissions`) ne sont pas renvoyées : les leviers n'exposent pas leurs émissions de départ.
- Les niveaux ne sont vérifiés que pour les leviers demandés : un EPCI sans élevage durable est calculé.
- Les hypothèses appliquées des leviers sont réunies ; si deux leviers annoncent la même clé, la valeur du dernier l'emporte.
## Valeurs par défaut de la SNBC3

Depuis l'année d'horizon, `projection` n'a plus besoin d'aucune évolution saisie : `{ anneeHorizon: 2030 }` suffit. Deux valeurs viennent par défaut des hypothèses de la SNBC3 (run 3, jeu `snbc3-hypotheses-nationales`), la saisie les remplaçant :

- **mix gazier** : `baisse du facteur du gaz = part de biométhane à l'horizon − part de 2023` (feuille `SG Agriculture`, bloc « Evolution du mix gazier » : `FE gaz × (1 − (part future − part actuelle))` ; fichier SNBC3, feuille Energie, ligne 100 : 3 % en 2023, 11 % en 2030, 20 % en 2035, 35 % en 2040, 54 % en 2045, 95 % en 2050), interpolée linéairement. La part actuelle du facteur de la Base Empreinte est prise égale à celle de 2023 : choix non validé. `decarbonationGaz` la remplace ;
- **sélection génétique** : 0 en 2030, 5 % en 2050 (fichier SNBC3, feuille Agriculture, ligne 63), interpolée ; non calculée à l'EPCI, faute d'effectifs. `selectionGenetique` la remplace.

Le mix électrique et les réseaux de chaleur n'ont pas de série publiée : ils restent saisis. Cas de test chiffré, région 84 avec le levier bâtiments à −20 % de gaz : 2030, 0,08 × 9 953,34 tCO2e de gaz restant = 796,27 ; 2050, sélection génétique 0,05 × 4 618 859,2 tCO2e entériques = 230 942,96.

## Mix énergétiques saisis (en option)

La feuille `SG Agriculture` et la documentation (8.1.4) prévoient l'évolution du facteur d'émission de l'électricité, du gaz et des réseaux de chaleur. Sans série nationale publiée, elles sont **saisies** :

```
projection: {
  anneeHorizon: 2030,
  decarbonationElectricite: { "2030": 0.2, "2035": 0.35, "2040": 0.5, "2045": 0.65, "2050": 0.8 },
  decarbonationGaz: { "2030": 0.1, "2035": 0.15, "2040": 0.2, "2045": 0.25, "2050": 0.3 },
  reductionFacteurChaleur: 0.1
}
```

`anneeHorizon` est obligatoire dans `projection` (2023 à 2050), même pour la seule sélection génétique ; elle est renvoyée dans `agricultureEvolution.horizonYear`. Les cinq années sont obligatoires pour l'électricité et le gaz, comme pour les marchandises ; la baisse est interpolée linéairement à `anneeHorizon` à partir de 0 en 2023. La chaleur prend une seule baisse du facteur moyen des réseaux du territoire.

```
électricité = émissions de la consommation électrique restante après le levier × baisse à l'horizon
gaz         = émissions de la consommation de gaz restante après le levier × baisse à l'horizon
chaleur     = émissions de la consommation de chaleur restante après le levier × reductionFacteurChaleur
```

La consommation restante est celle du territoire × (1 − fraction de réduction du levier `batimentsMachinesAgricoles`, 0 sans lui). Les produits pétroliers n'évoluent pas. Disponible à l'EPCI. Le paquet applique directement la baisse du facteur du gaz saisie, sans passer par la part de biogaz du tableur (dont la part actuelle vient de la base Empreinte, non versionnée).

Cas de test chiffré, région 84 (590 206,45 MWh d'électricité, levier à −10 %, décarbonation 0,26 à 2032 : 4 831,11 tCO2e) ; gaz à −20 %, baisse 0,12 : 1 194,4 tCO2e ; recalculés indépendamment.

## Sélection génétique (en option)

Le bloc `projection: { selectionGenetique }` ajoute `agricultureEvolution`. La feuille `SG Agriculture` (ligne 68) la définit comme un pourcentage de baisse du facteur d'émission du méthane de fermentation entérique, « compris entre 0 et 5 % » et « valable à l'horizon de 50 ans », donné par les hypothèses SNBC. Il est saisi par la collectivité (0 à 0,05).

```
remainingEntericEmissions = Σ effectif × (1 − fractionReductionEffectif) × (1 − fractionReductionEmissionsEnteriques) × FE entérique × PRG CH4 ÷ 1000
geneticSelectionReduction = selectionGenetique × remainingEntericEmissions
totalReduction            = reduction des leviers + geneticSelectionReduction
```

Sans le levier `elevageDurable`, les effectifs actuels du territoire servent de base. Régions et départements seulement : les effectifs n'existent pas à l'EPCI (`level_not_computed`).

Cas de test chiffré : 1 000 vaches (121 kg CH4) et 100 autres bovins (51 kg), PRG 28 : 3 530,8 tCO2e ; avec −10 % de vaches et −50 % d'émissions entériques des vaches : 1 524,6 + 142,8 = 1 667,4. Région 84, −10 % de vaches : 4 471 433,77 tCO2e restantes, soit 134 143,01 à 3 %.

- Le hors périmètre (rizières, chaulage, brûlage de résidus, environ 13 % des émissions agricoles) ne varie pas : la méthode ne propose pas d'évolution (feuille `SG Agriculture`, ligne 81).

## Limites

- Pas de projection : le tableur prévoit l'évolution structurelle du mix électrique, du mix gazier, du réseau de chaleur et de la sélection génétique (facteur d'émission du méthane de fermentation), sur les consommations et les facteurs des leviers.
- Les limites de chaque levier demandé s'appliquent aussi.
