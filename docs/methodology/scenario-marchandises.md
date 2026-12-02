# Scénario Marchandises : combinaison des leviers

Identifiant : `scenario_marchandises`. Niveau : région seulement (les données du transport de marchandises ne sont disponibles qu'à cette maille, doc 7.3.6). Fonction : `createCombiner` (`createDefaultCombiner`). Estimation à date, avec une projection de la population en option.

## Principe

Les leviers s'appliquent dans l'ordre de la figure 8-5 de la documentation fonctionnelle (juin 2026) : sobriété logistique, report modal, efficacité énergétique, électrification. Chaque levier transforme l'état du transport de marchandises ; le suivant part de l'état laissé par le précédent. Le premier levier de la chaîne donne donc son résultat seul, les suivants retirent moins.

L'état porte les t.km routières, ferroviaires et fluviales, les facteurs thermique et électrique du parc de poids lourds, et la part de véhicules à zéro émission. Les émissions sont `t.km routières × facteur moyen du parc + t.km ferroviaires × facteur ferroviaire + t.km fluviales × facteur fluvial`.

```
S0 = t.km routières de la région, parc lu
S1 = sobriété logistique(S0)     t.km routières × (1 − réduction)
S2 = report modal(S1)            la route perd (t.km − cyclo) × (% fer × 0,8064 + % fluvial × 0,8176) ; le ferroviaire gagne × 1,0164, le fluvial × 0,9576
S3 = efficacité(S2)              facteurs thermique et électrique × (1 − baisse)
S4 = électrification(S3)         part à zéro émission + part électrifiée (plafonnée à la part thermique)
réduction = émissions(S0) − émissions(S4)
```

## Projection de la population (en option)

Le bloc `projection` applique, après les leviers, l'évolution de la population à toutes les t.km (routières, ferroviaires et fluviales), comme la feuille `Scénario global transport` (« tonne.km PL après évolution population = tonne.km PL leviers × (nouveaux habitants + population actuelle) ÷ population actuelle ») :

```
S5 = S4 × (1 + évolutionPopulation)         t.km des trois modes
émissions projetées = émissions(S5)
réduction nette = E0 − émissions(S5)
```

`evolutionPopulation` est une variation relative : `0.05` pour une hausse de 5 %, `-0.05` pour une baisse de 5 %, au moins `-1`. Elle est saisie ; la documentation (8.1.3 et 8.2.3) propose par défaut la projection de l'Insee, absente du paquet. Le facteur est renvoyé sans arrondi. `reduction` et `steps` ne changent pas : ils sont à date, alors que `projection` est à l'année `horizonYear`, renvoyée en texte (`"2030"`) quand `anneeHorizon` est donnée et absente sinon, la projection ne suivant alors que la population.

### Consommation et biocarburants des poids lourds (`anneeHorizon`)

`anneeHorizon` (2023 à 2050, par exemple `2030`) est **obligatoire** dans le bloc `projection`, comme dans tous les scénarios : la projection est à cette année. Les facteurs d'émission du parc suivent la consommation moyenne réelle et l'incorporation de biocarburants des hypothèses de la SNBC3 (run 3, feuille Transports, jeu `snbc3-poids-lourds`) :

```
ratio thermique  = consommation diesel (L/100 km) à l'horizon ÷ en 2023
ratio électrique = consommation électrique (kWh/100 km) à l'horizon ÷ en 2023
ratio biocarburant = 1 − (incorporation dans le diesel à l'horizon − en 2023)
S5 = population(S4), puis facteur thermique × ratio thermique × ratio biocarburant, facteur électrique × ratio électrique
```

Entre deux années données (2023, 2030, 2035, 2040, 2045, 2050), la consommation est interpolée linéairement. Les ratios sont annoncés dans `appliedAssumptions` (`thermalConsumptionRatio`, `electricConsumptionRatio`, `biofuelEmissionFactorRatio`) ; `reduction` et `steps` ne changent pas. Région 84, horizon 2030 : ratios 0,843048, 0,980253 et 0,956 (incorporation de 8,6 % en 2023, 13 % en 2030).

Le tableur applique le ratio de chaque motorisation (diesel, gaz, électrique, hydrogène) ; le paquet applique celui du diesel au facteur thermique et celui de l'électrique au facteur électrique, sans pondération par motorisation (choix 9). #### Remplacer les valeurs de la SNBC3

Trois paramètres facultatifs remplacent les valeurs lues dans la SNBC3, de 0 à 1 : `baisseConsommationPoidsLourdsThermiques` (ratio thermique = `1 − valeur`), `baisseConsommationPoidsLourdsElectriques` (ratio électrique = `1 − valeur`) et `hausseIncorporationBiocarburants` (ratio biocarburant = `1 − valeur`). Chacun remplace sa valeur seule ; les autres restent celles de la SNBC3. `appliedAssumptions` annonce « Valeur saisie » pour chaque valeur remplacée. Cas de test : les valeurs 0,1, 0,1 et 0,05, celles de la SNBC3 dans le jeu de test, redonnent 37,09 tCO2e projetées ; 0,2, 0,1 et 0,04 donnent des ratios de 0,8, 0,9 et 0,96.

### Mix électrique (`decarbonationElectricite`)

La documentation (8.1.3) prend par défaut les hypothèses de la SNBC pour l'évolution du facteur d'émission de l'électricité, et le tableur (feuille `Scénario global transport`, ligne 239) précise que « le calcul de l'intensité carbone de l'électricité est réalisé par le Citepa sur la base des hypothèses SNBC de mix électrique ». Cette série n'est pas publiée : le paquet ne propose pas de valeur par défaut et demande à l'utilisateur de la saisir.

```
decarbonationElectricite: 0.2
facteur électrique × (1 − décarbonation à l'horizon)
```

La valeur est la baisse du facteur d'émission de l'électricité à l'année d'horizon par rapport à 2023, de 0 à 1 : une seule valeur, sans série ni interpolation. `decarbonationElectricite` exige `anneeHorizon`. Sans ce paramètre, le facteur électrique reste constant et `limits` l'annonce.

## Cas de test chiffré

Une région à 1 000 000 t.km routières, un parc à 25 % de véhicules à zéro émission, un facteur thermique de 0,08 et un facteur électrique de 0,0314758 kgCO2e/t.km (amont 0,0467 × 67,4 %), soit un facteur moyen de 0,06786895. Sobriété 10 %, report 10 % vers le ferroviaire et 5 % vers le fluvial, écoconduite à 100 % sans hausse du chargement (baisse de 15 %), électrification de 20 points.

| Étape | Émissions | Réduction de l'étape | Cumul |
|---|---|---|---|
| Départ | 67,87 | | |
| Sobriété logistique | 61,08 | 6,79 | 6,79 |
| Report modal | 55,14 | 5,94 | 12,73 |
| Efficacité | 47,09 | 8,05 | 20,78 |
| Électrification | 40,57 | 6,52 | 27,3 |

Total : 27,3 tCO2e évitées, contre 33,27 en additionnant les quatre leviers seuls (6,79 + 6,6 + 10,18 + 9,7). Les 5,97 tCO2e d'écart sont les t.km et les facteurs que les premiers leviers ont déjà réduits.

Avec un bloc `projection` (`evolutionPopulation` de 0,05, `anneeHorizon` à 2030, ratios de consommation de 0,9 pour le diesel et l'électrique et de biocarburant de 0,95 dans le jeu de test) : facteur 1,05, facteur thermique × 0,855, facteur électrique × 0,9, émissions projetées 37,09 tCO2e, réduction nette 30,78 tCO2e. `anneeHorizon` étant obligatoire, la consommation et les biocarburants sont toujours projetés avec la population.

Avec en plus une décarbonation de l'électricité de 50 % en 2030 : facteur électrique × 0,45, émissions projetées 32,6 tCO2e, réduction nette 35,27 tCO2e. Valeurs du test `combine.spec.ts`.

## Choix faits

| # | Choix | Source ou statut |
|---|---|---|
| 1 | L'ordre est celui de la figure 8-5, quelle que soit la place des blocs dans la requête | documentation fonctionnelle (juin 2026), figure 8-5 ; feuille `Scénario global transport` |
| 2 | Un bloc de levier absent laisse le levier inactif ; sans aucun bloc, la réduction est nulle | choix de conception, non validé |
| 3 | L'efficacité baisse les facteurs thermique et électrique du parc, comme « FE PL après efficacité et électrification » du Scénario global | feuille `Scénario global transport` |
| 4 | Les t.km de cyclo-logistique sont retranchées de la route au moment du report modal, sans crédit, comme le levier seul ; le tableau de combinaison du tableur ne les liste pas | levier `transport_marchandises_report_modal`, choix 3 ; à arbitrer |
| 5 | Les formes « % × valeur » du Scénario global (report modal, efficacité) sont lues « (1 − %) × valeur » | correction 4 de `docs/methodology/formula-corrections.md` |
| 6 | Les limites de données de `transport_marchandises_sobriete_logistique` sont toujours annoncées, car les trois autres leviers les citent | choix de conception, non validé |
| 7 | L'électrification est plafonnée à la part thermique du parc de la région, et l'hypothèse est annoncée | levier `transport_marchandises_electrification` |
| 8 | L'évolution de la population multiplie les t.km des trois modes, saisie par la collectivité | feuille `Scénario global transport` ; valeur par défaut de l'Insee absente du paquet |
| 9 | Le facteur du diesel suit la formule `1 − (part cible − part actuelle)`, avec la part de 2023 des hypothèses SNBC3 pour « actuelle », appliquée au facteur thermique du parc. Le ratio de consommation du diesel s'applique au facteur thermique, celui de l'électrique au facteur électrique ; gaz et hydrogène suivent le thermique et le zéro émission, sans pondération par motorisation | choix de conception, non validé ; hypothèses SNBC3 run 3, feuille Transports |
| 10 | La décarbonation de l'électricité est saisie à l'année d'horizon, sans valeur par défaut ; l'absence de série publique est volontairement rendue visible | tableur, `Scénario global transport`, ligne 239 ; choix de conception, non validé |

## Limites

- `projection.steps` détaille la projection dans l'ordre de la documentation (8.2.3) : `population` (t.km des trois modes), `vehicle_consumption` (ratios de consommation des poids lourds), `electricity_mix` (si `decarbonationElectricite` est saisi), `biofuels` (incorporation dans le diesel). Chaque étape donne `reduction` (positive quand les émissions baissent) et `cumulativeReduction`, comptées à partir des émissions après les leviers ; la dernière vaut `émissions après les leviers − projectedEmissions`. Écart entre états cumulés, dans cet ordre ; le hors périmètre reste dans `projectedOutOfScopeEmissions`.
- Hors périmètre, comme la feuille `Scénario global transport` (« Identification et variation du hors périmètre », matrice C19:Q27). Deux saisies exclusives, en tCO2e par an, tirées de l'inventaire : `emissionsHorsPerimetreParVehicule: { vul, poidsLourds, nonRoutier }`, ou `emissionsHorsPerimetre` (un total) réparti avec la clé nationale de la SNBC3 en 2023 (jeu `snbc3-emissions-transport`) : véhicules utilitaires légers 71,81 %, non routier 28,19 %, rien aux poids lourds, déjà dans le périmètre des leviers. Les véhicules utilitaires légers suivent la population, la baisse de consommation des voitures thermiques (colonne N de la matrice, « Baisse consommat° VP » : SNBC3, 59,53 kWh/100 km en 2023 et 54,30 en 2030, ou `baisseConsommationVoiture` saisie, de 0 à 1, depuis le 2026-12-02) et les biocarburants du diesel ; les poids lourds, la population, le ratio de consommation du diesel et les biocarburants ; le non routier, la seule population. `projectedTotalEmissions` additionne le résultat à `projectedEmissions` ; `netReduction` ne change pas. Région 84, +4 %, consommation des poids lourds −50 %, des voitures 0 %, biocarburants +10 points : 1 000 tCO2e de véhicules utilitaires légers donnent 936 (748,8 avec −20 % pour les voitures, 853,69 avec la SNBC3 en 2030), de poids lourds 468, de non routier 1 040, un total de 1 000 donne 965,32. Région 84, 2030, population constante et valeurs de la SNBC3 : un total de 1 000 donne 908,03 (968,4 sans la consommation des véhicules utilitaires légers). La série des voitures (`snbc3-hypotheses-nationales`) n'est lue, et annoncée dans `datasets`, que si un hors périmètre est saisi sans `baisseConsommationVoiture`. La doc (8.2.3) ne retient que la population pour ce hors périmètre : le paquet suit le tableur.
- Sans bloc `projection`, l'estimation est à date. Avec le bloc, qui exige `anneeHorizon`, seules la population, la consommation des poids lourds, les biocarburants et, si elle est saisie, la décarbonation de l'électricité sont projetées .
- Niveau région seulement.
- Les véhicules utilitaires légers ne sont pas couverts, et les t.km sont affectées aux lieux de chargement et de déchargement, pas aux régions de transit (doc 7.3.6.4) ; ces limites du levier de sobriété logistique sont toujours annoncées.
- Les limites de chaque levier demandé s'appliquent aussi.
