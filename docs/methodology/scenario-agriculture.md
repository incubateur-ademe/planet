# Scénario Agriculture : combinaison des leviers

Identifiant : `scenario_agriculture`. Niveaux : ceux des leviers demandés (région, département et EPCI, sauf `elevage_durable` qui n'est pas calculé à l'EPCI). Estimation à date, sans évolution structurelle ni bloc `projection` (documentation 8.2.1).

## Principe

La feuille `SG Agriculture` du tableur dit : « La méthode ne considère pas d'interdépendance entre les leviers. Donc la combinaison des leviers est une somme. » Le scénario somme donc les réductions de `fertilisation_azotee`, `elevage_durable` et `batiments_machines_agricoles`. Chaque étape de `steps` est la réduction du levier seul, et `cumulativeReduction` le cumul dans l'ordre de la réponse.

Contrairement à Déchets, Marchandises et Personnes, aucun état n'est enchaîné : le résultat du scénario est la somme des résultats des estimations seules, chacun arrondi à deux décimales avant la somme.

## Particularités

- Les émissions de départ (`baselineEmissions`) ne sont pas renvoyées : les leviers n'exposent pas leurs émissions de départ.
- Les niveaux ne sont vérifiés que pour les leviers demandés : un EPCI sans élevage durable est calculé.
- Les hypothèses appliquées des leviers sont réunies ; si deux leviers annoncent la même clé, la valeur du dernier l'emporte.

## Ce qui n'est pas modélisé

- **Sélection génétique, régimes alimentaires, besoins en quantité, BIO, intensité carbone des vecteurs** : la doc (8.2.1) dit « PlanET propose de ne pas modéliser ces influences » ; la collectivité les traduit dans les paramètres des leviers (par exemple `fractionReductionEmissionsEnteriques` du levier élevage pour la sélection génétique, les fractions de réduction du levier bâtiments et machines pour l'énergie). Le schéma de la même section (figure 8-2) et la feuille `SG Agriculture` projettent pourtant les mix électrique et gazier, les réseaux de chaleur et la sélection génétique : le paquet suit le texte de la doc (décision du 2026-12-02), et un bloc `projection` est refusé.
- **Hors périmètre** (rizières, chaulage, brûlage de résidus, environ 13 % des émissions agricoles) : constant (feuille `SG Agriculture`, ligne 81 ; doc 8.2.1 et 8.3). Annoncé dans la limite « Sans évolution structurelle », toujours renvoyée.

## Limites

- Estimation à date : le résultat ne tient compte ni de la population ni des hypothèses nationales.
- Les limites de chaque levier demandé s'appliquent aussi.
