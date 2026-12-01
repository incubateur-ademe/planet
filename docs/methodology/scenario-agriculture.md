# Scénario Agriculture : combinaison des leviers

Identifiant : `scenario_agriculture`. Niveaux : ceux des leviers demandés (région, département et EPCI, sauf `elevage_durable` qui n'est pas calculé à l'EPCI). Estimation à date, avec la sélection génétique en option.

## Principe

La feuille `SG Agriculture` du tableur dit : « La méthode ne considère pas d'interdépendance entre les leviers. Donc la combinaison des leviers est une somme. » Le scénario somme donc les réductions de `fertilisation_azotee`, `elevage_durable` et `batiments_machines_agricoles`. Chaque étape de `steps` est la réduction du levier seul, et `cumulativeReduction` le cumul dans l'ordre de la réponse.

Contrairement à Déchets, Marchandises et Personnes, aucun état n'est enchaîné : le résultat du scénario est la somme des résultats des estimations seules, chacun arrondi à deux décimales avant la somme.

## Particularités

- Les émissions de départ (`baselineEmissions`) ne sont pas renvoyées : les leviers n'exposent pas leurs émissions de départ.
- Les niveaux ne sont vérifiés que pour les leviers demandés : un EPCI sans élevage durable est calculé.
- Les hypothèses appliquées des leviers sont réunies ; si deux leviers annoncent la même clé, la valeur du dernier l'emporte.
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
