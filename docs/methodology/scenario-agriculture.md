# Scénario Agriculture : combinaison des leviers

Identifiant : `scenario_agriculture`. Niveaux : ceux des leviers demandés (région, département et EPCI, sauf `elevage_durable` qui n'est pas calculé à l'EPCI). Estimation à date, avec les évolutions structurelles saisies en option.

## Principe

La feuille `SG Agriculture` du tableur dit : « La méthode ne considère pas d'interdépendance entre les leviers. Donc la combinaison des leviers est une somme. » Le scénario somme donc les réductions de `fertilisation_azotee`, `elevage_durable` et `batiments_machines_agricoles`. Chaque étape de `steps` est la réduction du levier seul, et `cumulativeReduction` le cumul dans l'ordre de la réponse.

Contrairement à Déchets, Marchandises et Personnes, aucun état n'est enchaîné : le résultat du scénario est la somme des résultats des estimations seules, chacun arrondi à deux décimales avant la somme.

## Particularités

- Les émissions de départ (`leverScopeEmissions`) ne sont pas renvoyées : les leviers n'exposent pas leurs émissions de départ.
- Les niveaux ne sont vérifiés que pour les leviers demandés : un EPCI sans élevage durable est calculé.
- Les hypothèses appliquées des leviers sont réunies ; si deux leviers annoncent la même clé, la valeur du dernier l'emporte.

## Inventaire à date (en option)

`inventaireADate` donne la première colonne du graphique en cascade : saisi (`{ source: 'saisie', emissions: 8000000 }`, positif ou nul) ou lu dans le secteur Agriculture de l'inventaire territorialisé du CITEPA de 2021 (`{ source: 'citepa' }`, région, département et EPCI). Le bouquet des observatoires est refusé tant que son indicateur de l'agriculture (0101.0103) n'est pas extrait.

Comme les leviers ne renvoient pas d'émissions de départ, l'inventaire n'est pas partagé entre leur part et le hors périmètre. La réponse ajoute `inventoryAtDate` : `source`, `year`, `emissions` et `emissionsAfterLevers`, l'inventaire moins la somme des réductions, la dernière colonne à date (décidé le 2026-12-15). Avec `projection`, les étapes de `agricultureEvolution` continuent depuis cette colonne.

Cas de test chiffré, région 84 : 7 890 637,74 tCO2e (CITEPA 2021), moins la réduction de `fertilisationAzotee` à 10 %.

Limite : le contenu du secteur Agriculture diffère d'un inventaire à l'autre (engins, sylviculture, consommations d'énergie) ; les réductions viennent des données des leviers et l'année de l'inventaire n'est pas la leur. Elle est annoncée dans l'hypothèse `inventoryAtDate`.
## Valeurs par défaut de la SNBC3

Depuis l'année d'horizon, `projection` n'a plus besoin d'aucune évolution saisie : `{ anneeHorizon: 2030 }` suffit. Deux valeurs viennent des hypothèses de la SNBC3 (run 3, jeu `snbc3-hypotheses-nationales`) :

- **mix gazier** : `baisse du facteur du gaz = part de biométhane à l'horizon − part de 2023` (feuille `SG Agriculture`, bloc « Evolution du mix gazier » : `FE gaz × (1 − (part future − part actuelle))` ; fichier SNBC3, feuille Energie, ligne 100 : 3 % en 2023, 11 % en 2030, 20 % en 2035, 35 % en 2040, 54 % en 2045, 95 % en 2050), interpolée linéairement. La part actuelle du facteur de la Base Empreinte est prise égale à celle de 2023 : choix non validé. Paramètre d'évolution nationale, « fixé par la méthode » (feuille `Scénario global structure`, A54 ; feuille `SG Agriculture`, lignes 73 et 74) : il ne se saisit pas, `decarbonationGaz` est refusé depuis la 0.3.0 ;
- **sélection génétique** : 0 en 2030, 5 % en 2050 (fichier SNBC3, feuille Agriculture, ligne 63), interpolée ; non calculée à l'EPCI, faute d'effectifs. Paramètre d'évolution territoriale (feuille `SG Agriculture`, ligne 68) : `selectionGenetique` la remplace.

Le mix électrique et les réseaux de chaleur n'ont pas de série publiée : ils restent saisis. Cas de test chiffré, région 84 avec le levier bâtiments à −20 % de gaz : 2030, 0,08 × 9 953,34 tCO2e de gaz restant = 796,27 ; 2050, sélection génétique 0,05 × 4 618 859,2 tCO2e entériques = 230 942,96.

## Mix énergétiques saisis (en option)

La feuille `SG Agriculture` et la documentation (8.1.4) prévoient l'évolution du facteur d'émission de l'électricité, du gaz et des réseaux de chaleur. Le gaz suit la SNBC3 ; l'électricité et les réseaux de chaleur, sans série nationale publiée, sont **saisis** :

```
projection: {
  anneeHorizon: 2030,
  decarbonationElectricite: 0.26,
  reductionFacteurChaleur: 0.1
}
```

`agricultureEvolution.steps` détaille l'évolution comme les barres de la figure 8-2 de la documentation, dans cet ordre : `electricity_gas_mix` (mix électrique, s'il est saisi, et mix gazier, toujours, la SNBC3 par défaut), `heat_networks` (si `reductionFacteurChaleur` est saisi), `genetic_selection` (si elle est calculée : pas à l'EPCI). Chaque étape donne `reduction` et `cumulativeReduction`, cumulée depuis la réduction des leviers ; la dernière vaut `totalReduction − reduction`. Les évolutions s'appliquent chacune aux émissions restantes après les leviers, sans interaction, comme la feuille `SG Agriculture` : l'ordre ne change pas leurs montants. Les champs `electricityDecarbonationReduction`, `gasDecarbonationReduction`, `heatDecarbonationReduction` et `geneticSelectionReduction` restent.

`anneeHorizon` est obligatoire dans `projection` (2023 à 2050), même pour la seule sélection génétique ; elle est renvoyée dans `agricultureEvolution.horizonYear`. `decarbonationElectricite` est la baisse du facteur d'émission à l'année d'horizon par rapport à 2023, de 0 à 1 : une seule valeur, sans série ni interpolation. La chaleur prend une seule baisse du facteur moyen des réseaux du territoire.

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

- Sans bloc `projection`, estimation à date. Avec le bloc, le paquet suit la feuille `SG Agriculture` et le schéma 8-2 de la documentation (mix électrique, mix gazier, réseaux de chaleur, sélection génétique), alors que le texte de 8.2.1 propose de ne pas modéliser ces influences : choix du 2026-12-02, les scénarios globaux suivent le tableur.
- Les limites de chaque levier demandé s'appliquent aussi.
