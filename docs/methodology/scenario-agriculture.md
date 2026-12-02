# Scénario Agriculture : combinaison des leviers

Identifiant : `scenario_agriculture`. Niveaux : ceux des leviers demandés (région, département et EPCI, sauf `elevage_durable` qui n'est pas calculé à l'EPCI). Estimation à date, avec les évolutions structurelles des mix énergétiques en option.

## Principe

La feuille `SG Agriculture` du tableur dit : « La méthode ne considère pas d'interdépendance entre les leviers. Donc la combinaison des leviers est une somme. » Le scénario somme donc les réductions de `fertilisation_azotee`, `elevage_durable` et `batiments_machines_agricoles`. Chaque étape de `steps` est la réduction du levier seul, et `cumulativeReduction` le cumul dans l'ordre de la réponse.

Contrairement à Déchets, Marchandises et Personnes, aucun état n'est enchaîné : le résultat du scénario est la somme des résultats des estimations seules, chacun arrondi à deux décimales avant la somme.

## Particularités

- Les émissions de départ (`baselineEmissions`) ne sont pas renvoyées : les leviers n'exposent pas leurs émissions de départ.
- Les niveaux ne sont vérifiés que pour les leviers demandés : un EPCI sans élevage durable est calculé.
- Les hypothèses appliquées des leviers sont réunies ; si deux leviers annoncent la même clé, la valeur du dernier l'emporte.

## Évolutions structurelles (en option)

Le bloc `projection` ajoute `agricultureEvolution`. `anneeHorizon` y est obligatoire (2023 à 2050) et renvoyée dans `agricultureEvolution.horizonYear`. La doc (8.1.4) embarque l'intensité carbone de l'électricité et du gaz ; la feuille `SG Agriculture` modélise aussi les réseaux de chaleur. `{ anneeHorizon: 2030 }` suffit : le mix gazier a une valeur par défaut.

```
projection: {
  anneeHorizon: 2030,
  decarbonationElectricite: 0.26,
  decarbonationGaz: 0.12,
  reductionFacteurChaleur: 0.1
}
```

```
électricité = émissions de la consommation électrique restante après le levier × decarbonationElectricite
gaz         = émissions de la consommation de gaz restante après le levier × baisse du facteur du gaz
chaleur     = émissions de la consommation de chaleur restante après le levier × reductionFacteurChaleur
totalReduction = reduction des leviers + électricité + gaz + chaleur
```

- **Mix gazier par défaut** : `baisse = part de biométhane à l'horizon − part de 2023` (feuille `SG Agriculture`, bloc « Evolution du mix gazier » : `FE gaz × (1 − (part future − part actuelle))` ; SNBC3 run 3, feuille Energie, ligne 100 : 3 % en 2023, 11 % en 2030, 20 % en 2035, 35 % en 2040, 54 % en 2045, 95 % en 2050, interpolée). La part actuelle du facteur de la Base Empreinte est prise égale à celle de 2023 : choix non validé. `decarbonationGaz` la remplace.
- **Électricité et chaleur** : sans série publiée, saisies (baisse du facteur à l'année d'horizon par rapport à 2023, de 0 à 1) ; sinon non calculées.
- La consommation restante est celle du territoire × (1 − fraction de réduction du levier `batimentsMachinesAgricoles`, 0 sans lui). Les produits pétroliers n'évoluent pas. Disponible à l'EPCI.

Cas de test chiffré, région 84 : électricité, 590 206,45 MWh, levier à −10 %, baisse 0,26 en 2032 : 4 831,11 tCO2e ; gaz à −20 %, baisse saisie 0,12 : 1 194,4 tCO2e ; gaz par défaut en 2030, 0,08 × 9 953,34 tCO2e = 796,27 ; recalculés indépendamment.

## Ce qui n'est pas modélisé

- **Sélection génétique, régimes alimentaires, besoins en quantité, BIO** : la doc (8.2.1) dit « PlanET propose de ne pas modéliser ces influences » ; la collectivité les traduit dans les paramètres des leviers (par exemple `fractionReductionEmissionsEnteriques` du levier élevage pour la sélection génétique). La feuille `SG Agriculture` modélise la sélection génétique ; le paquet suit la doc.
- **Hors périmètre** (rizières, chaulage, brûlage de résidus, environ 13 % des émissions agricoles) : constant (feuille `SG Agriculture`, ligne 81 ; doc 8.2.1 et 8.3). Annoncé dans la limite « Évolutions structurelles : mix énergétiques seulement ».

## Limites

- Sans bloc `projection`, estimation à date.
- Les limites de chaque levier demandé s'appliquent aussi.
