# Scénario Agriculture : combinaison des leviers

Identifiant : `scenario_agriculture`. Niveaux : ceux des leviers demandés (région, département et EPCI, sauf `elevage_durable` qui n'est pas calculé à l'EPCI). Estimation à date, sans projection.

## Principe

La feuille `SG Agriculture` du tableur dit : « La méthode ne considère pas d'interdépendance entre les leviers. Donc la combinaison des leviers est une somme. » Le scénario somme donc les réductions de `fertilisation_azotee`, `elevage_durable` et `batiments_machines_agricoles`. Chaque étape de `steps` est la réduction du levier seul, et `cumulativeReduction` le cumul dans l'ordre de la réponse.

Contrairement à Déchets, Marchandises et Personnes, aucun état n'est enchaîné : le résultat du scénario est la somme des résultats des estimations seules, chacun arrondi à deux décimales avant la somme.

## Particularités

- Les émissions de départ (`baselineEmissions`) ne sont pas renvoyées : les leviers n'exposent pas leurs émissions de départ.
- Les niveaux ne sont vérifiés que pour les leviers demandés : un EPCI sans élevage durable est calculé.
- Les hypothèses appliquées des leviers sont réunies ; si deux leviers annoncent la même clé, la valeur du dernier l'emporte.
- Le hors périmètre (rizières, chaulage, brûlage de résidus, environ 13 % des émissions agricoles) ne varie pas : la méthode ne propose pas d'évolution (feuille `SG Agriculture`, ligne 81).

## Limites

- Pas de projection : le tableur prévoit l'évolution structurelle du mix électrique, du mix gazier, du réseau de chaleur et de la sélection génétique (facteur d'émission du méthane de fermentation), sur les consommations et les facteurs des leviers.
- Paramètres de `elevage_durable` encore en anglais (types d'animaux imbriqués).
- Les limites de chaque levier demandé s'appliquent aussi.
