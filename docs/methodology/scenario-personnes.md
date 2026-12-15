# Scénario Personnes : combinaison des leviers

Identifiant : `scenario_personnes`. Niveaux : région, département et EPCI, comme les quatre leviers. Fonction : `createCombiner` (`createDefaultCombiner`). Estimation à date, avec une projection de la population en option. Périmètre : déplacements domicile-travail de moins de 100 km, voiture et transport collectif.

## Principe

Les leviers s'appliquent dans l'ordre du tableau de combinaison de la feuille `Scénario global transport` (documentation fonctionnelle, juin 2026, 8.2) : sobriété des déplacements, report modal, efficacité énergétique, électrification. Chaque levier transforme l'état du transport de personnes ; le suivant part de l'état laissé par le précédent. Le premier levier de la chaîne donne donc son résultat seul, les suivants retirent moins.

L'état porte les passagers.km par semaine de la voiture et du transport collectif, les facteurs d'émission par passager.km (moyen, thermique et électrique) de la voiture et du bus, les parts thermiques du parc, la part ferroviaire et son facteur. Les émissions sont `(passagers.km voiture × facteur voiture + passagers.km transport collectif × (part ferroviaire × facteur ferroviaire + (1 − part ferroviaire) × facteur bus)) × 52,14 ÷ 1 000`.

```
S0 = flux du territoire, parc lu
S1 = sobriété(S0)           passagers.km voiture et transport collectif × (1 − réduction)
S2 = report modal(S1)       voiture × (1 − % vers TC − % vers actifs) ; TC × (1 − % TC vers actifs) + voiture × % vers TC
S3 = efficacité(S2)         facteurs voiture et bus × (1/(1 + hausse d'occupation) × (1 − application × 10 %))
S4 = électrification(S3)    facteur moyen − part électrifiée × (facteur thermique − facteur électrique), plafonnée à la part thermique du parc
réduction = émissions(S0) − émissions(S4)
```

L'efficacité baisse les trois facteurs (moyen, thermique, électrique), comme « FE VP après efficacité et électrification = FE VP parc électrifié × % baisse des émissions des VP » du tableur : la baisse d'efficacité et la composition du parc se multiplient.

## Projection de la population (en option)

Le bloc `projection` applique, après les leviers, l'évolution de la population aux passagers.km de la voiture et du transport collectif :

```
S5 = S4 × (1 + evolutionPopulation)
émissions projetées = émissions(S5)        réduction nette = E0 − émissions(S5)
```

`evolutionPopulation` est une variation relative saisie (`0.05` pour +5 %, au moins `-1`) ; la documentation propose par défaut la projection de l'Insee, absente du paquet. Le résultat ajoute `projection` : `populationFactor`, `projectedEmissions`, `netReduction` ; `reduction` et `steps` ne changent pas.

## Évolutions saisies et évolutions nationales

Le tableur (feuille `Scénario global transport`, bloc « Evolution structurelle ») et la doc (8.2.3, 8.1.4) projettent aussi l'emploi, la consommation par km des véhicules, les biocarburants et le mix électrique. Le tableur range l'emploi parmi les paramètres d'évolution territoriale, que la collectivité peut modifier, et la consommation, les biocarburants et le mix électrique parmi les paramètres d'évolution nationale, « fixés par la méthode » (feuille `Scénario global structure`, A48 et A54). Depuis la 0.3.0, la consommation et les biocarburants viennent donc de la SNBC3 et ne se saisissent pas. Le mix électrique se saisit encore, faute de série publiée (voir plus bas). Saisies possibles dans `projection` :

```
projection: {
  evolutionPopulation: 0.05,
  evolutionEmplois: 0.03,
  repartitionFluxDomicileTravail: { residentsSurPlace: 0.4, residentsHorsTerritoire: 0.4, frontaliers: 0.2 },
  anneeHorizon: 2030,
  decarbonationElectricite: 0.26
}
```

`anneeHorizon` est obligatoire dans `projection` (2023 à 2050), même sans mix saisi ; elle est renvoyée dans `projection.horizonYear`.

**Valeurs de la SNBC3** (run 3), fixées par la méthode : la consommation et les biocarburants viennent du fichier du ministère.

| Évolution | Valeur |
|---|---|
| consommation des voitures | thermique : `1 − consommation des voitures thermiques à l'horizon ÷ en 2023` (feuille Transports, ligne 132, kWh par 100 km) ; électrique : même rapport sur la ligne 131 |
| consommation des transports collectifs | consommation des poids lourds, diesel (thermique) et électrique, rapportée à 2023 (« PL, TC compris », doc 8.2.3), jeu `snbc3-poids-lourds` |
| biocarburants | bus : hausse du taux d'incorporation dans le diesel depuis 2023 ; voiture : moyenne de la hausse dans l'essence (ligne 233) et dans le diesel (ligne 234), le paquet ne distinguant pas essence et diesel du parc thermique |

Le mix électrique reste saisi : la série du CITEPA, calculée sur le mix de la SNBC, n'est pas publiée, et le fichier SNBC3_Hypotheses_AMS_Run3.xlsx ne donne pas la production d'électricité qui permettrait de la dériver (feuille Energie, lignes 13 à 23, vides). Cas de test chiffré, région 84 en 2030 : consommation des voitures thermiques −8,79 % (54,295 ÷ 59,530) et électriques −1,51 % (17,136 ÷ 17,4).

```
facteur des passagers.km = résidents sur place × (1 + population + emploi)
                         + résidents hors du territoire × (1 + population)
                         + frontaliers × (1 + emploi)
```

(doc 8.2.3 : la population porte sur les résidents, l'emploi sur ceux qui travaillent sur le territoire ; forme du tableur `D1 × [I1 × (1 + p) + I1 ÷ (I1 + I3) × ΔE]`, additive). Sans `evolutionEmplois`, l'emploi suit la population (doc 8.2.3 : « par règle de trois »). Sans `repartitionFluxDomicileTravail`, le facteur reste `1 + population` pour tous les flux. `evolutionEmplois` exige `repartitionFluxDomicileTravail`, la répartition (somme 1) étant celle des passagers.km domicile-travail, identique pour la voiture et le transport collectif.

Sur les facteurs d'émission de l'état après les leviers : la consommation de la SNBC3 baisse les facteurs thermique, électrique et moyen de la voiture et du bus ; puis le mix électrique baisse la part électrique du parc de la baisse saisie à l'année d'horizon, de 0 à 1 (par rapport à 2023) ; puis les biocarburants de la SNBC3 baissent la part thermique. Le facteur moyen reste la moyenne pondérée des deux. Le ferroviaire ne change pas.

Cas de test chiffré : bus avec 60 % de parc thermique (0,08 par passager.km), 40 % électrique (0,0095 à l'état initial ; facteur du domaine 0,006403 à l'horizon) : consommation −10 %, électricité −50 %, biocarburants −20 % donnent 0,0576 et 0,00288135, soit un facteur moyen de 0,03682746 au lieu de 0,0518 ; flux 0,4 / 0,4 / 0,2 avec population +10 % et emploi +20 % : facteur 0,4 × 1,3 + 0,4 × 1,1 + 0,2 × 1,2 = 1,2.

`projection.steps` détaille la projection comme la figure 8-4 de la documentation, une étape par évolution appliquée et dans cet ordre : `population_employment` (passagers.km × facteur de population et d'emploi), `vehicle_consumption` (baisses de consommation des voitures et des transports collectifs, SNBC3 par défaut), `electricity_mix` (si `decarbonationElectricite` est saisi), `biofuels` (SNBC3 par défaut). Chaque étape donne `reduction` (positive quand les émissions baissent) et `cumulativeReduction`, comptées à partir des émissions après les leviers ; la dernière vaut `émissions après les leviers − projectedEmissions`. Chaque étape est l'écart entre deux états cumulés, dans l'ordre de la figure. Le hors périmètre reste dans `projectedOutOfScopeEmissions`. Région 84, sobriété, report modal, efficacité et électrification à 10 %, +5 % d'habitants, consommation des voitures −17 % et des transports collectifs −10 %, biocarburants 14 %, électricité 15 % : population −55 314,42, consommation 186 503,58, mix électrique 1 221,92, biocarburants 132 232,66, soit 264 643,74 de 1 106 288,36 à 841 644,62 tCO2e.

### Hors périmètre (facultatif)

Les émissions hors périmètre (déplacements hors domicile-travail en voiture, deux-roues motorisés, bus et cars) ne sont pas dans les données du paquet ; la collectivité les tire de son inventaire. Elle les saisit de deux façons, exclusives :

- `emissionsHorsPerimetreParVehicule: { voitures, deuxRoues, busCars }` (tCO2e par an, ≥ 0), comme la feuille `Scénario global transport` (« Identification et variation du hors périmètre ») ;
- `emissionsHorsPerimetre` (un total, tCO2e par an, ≥ 0), réparti avec la clé nationale des émissions hors domicile-travail de la SNBC3 en 2023 (jeu `snbc3-emissions-transport`) : voitures 89,32 %, bus et cars 7,30 %, deux-roues 3,38 %. La doc (8.3) propose cette répartition nationale par défaut.

Chaque type suit la chaîne de la matrice C19:Q27 de la feuille `Scénario global transport`, mix électrique compris :

| Type | Électrification des leviers | Population | Consommation | Mix électrique | Biocarburants |
|---|---|---|---|---|---|
| Voitures | oui | oui | oui | oui | oui |
| Deux-roues | non | oui | non | sans effet (pas de part électrique) | oui, de l'essence |
| Bus et cars | oui | oui | oui, celle des transports collectifs | oui | oui |

Le tableau des lignes 247 à 253 de la même feuille n'a ni mix ni consommation des bus ; il contredit la matrice, que la doc (8.2.3) rejoint sur le mix. Le paquet suit la matrice depuis le 2026-12-02.

`projectedOutOfScopeEmissions = Σ saisie du type × (1 + evolutionPopulation) × facteur du type après évolutions ÷ facteur actuel`, et `projectedTotalEmissions = projectedEmissions + projectedOutOfScopeEmissions`. `netReduction` ne change pas. Cas de test, région 84 : 1 000 tCO2e de voitures, +4 % d'habitants et 10 % de consommation en moins donnent 936 ; avec 50 % de voitures électrifiées dans les leviers, 533,82 ; un total de 1 000 en 2030, population constante et valeurs SNBC3 par défaut, 875,01 ; 1 000 de bus et cars dans les mêmes conditions, 818,59.

Limites : les bus et cars saisis comprennent la part du domicile-travail déjà comptée par les leviers si la collectivité la reprend de son inventaire ; l'emploi n'est pas appliqué au hors périmètre ; la doc (8.2.3) n'applique pas l'électrification des leviers, à l'inverse du tableur, que le paquet suit pour les scénarios globaux.

## Paramètres

`fractionFerroviaireTransportsCollectifs` se saisit **une fois**, au niveau de `parameters`, et vaut pour les quatre leviers (24 % hors Île-de-France, 82 % en Île-de-France par défaut). Un bloc de levier qui le contient est refusé (`unknown_parameter`). Les autres paramètres sont ceux du levier du même nom, dans les blocs `sobrieteDeplacements`, `reportModal`, `efficacite` et `electrification`, tous facultatifs.

## Cas de test chiffré

Un territoire à 1 000 000 passagers.km par semaine en voiture (0,14 kgCO2e/véhicule.km) et 500 000 en transport collectif (bus à 0,8 kgCO2e/véhicule.km), part ferroviaire de 25 %, parc thermique à 90 % pour la voiture (0,15) et pour le bus (0,85). Sobriété 10 % ; report 10 % vers le transport collectif, 5 % vers les modes actifs, 20 % du transport collectif vers les modes actifs ; écoconduite voiture à 100 %, hausse d'occupation des bus de 25 % ; électrification de 50 % des voitures et 40 % des bus.

| Étape | Réduction de l'étape | Cumul | Levier seul |
|---|---|---|---|
| Sobriété des déplacements | 687,88 | 687,88 | 687,88 |
| Report modal | 703,89 | 1 391,77 | 782,1 |
| Efficacité | 680,43 | 2 072,2 | 834,24 |
| Électrification | 2 250,4 | 4 322,6 | 3 240,43 |

Départ : 6 878,8 tCO2e. Total : 4 322,6 tCO2e évitées, contre 5 544,65 en additionnant les quatre leviers seuls. Valeurs du test `combine.spec.ts`.

Avec une projection de +5 % de population : émissions projetées 2 684,01 tCO2e (2 556,2 × 1,05), réduction nette 4 194,79.

## Choix faits

| # | Choix | Source ou statut |
|---|---|---|
| 1 | L'ordre est celui du tableau de combinaison, quelle que soit la place des blocs dans la requête | feuille `Scénario global transport`, lignes 34 à 40 |
| 2 | Un bloc de levier absent laisse le levier inactif ; sans aucun bloc, la réduction est nulle | choix de conception, non validé |
| 3 | La part ferroviaire est saisie une fois pour le scénario | choix de conception, non validé |
| 4 | Un seul pourcentage de réduction des déplacements pour la voiture et le transport collectif, comme le levier : la documentation (7.3.2.1) parle d'un paramètre global « tous modes de transports confondus », que les formes du scénario global appliquent à chaque mode ; les deux-roues sont hors périmètre | documentation fonctionnelle 7.3.2.1 |
| 5 | Les deux-roues motorisés restent hors périmètre | documentation fonctionnelle p. 58 |
| 6 | Les limites communes (périmètre, part du ferré, deux-roues, facteur des voitures) sont reprises du levier d'efficacité et toujours annoncées | choix de conception, non validé |
| 7 | La projection multiplie les passagers.km par la population et, si la répartition des flux est saisie, par l'emploi selon les trois catégories de la documentation (résidents sur place, résidents hors du territoire, frontaliers) | documentation 8.2.3 ; feuille `Scénario global transport` |

## Limites

- Inventaire du CITEPA : la part des leviers compte l'électricité des véhicules électriques, que le secteur Transports du CITEPA range dans son secteur Energie. Le hors périmètre déduit en est sous-estimé, d'un écart non chiffré, faible tant que la part de véhicules électriques l'est ; la limite est annoncée dans l'hypothèse `inventoryAtDate`. Le bouquet des observatoires (scope 1 et 2) n'a pas cet écart.
- Sans bloc `projection`, estimation à date. Avec le bloc, la population et les évolutions saisies (emploi, consommation, biocarburants, mix électrique) sont projetées ; les résidents sur place suivent `1 + population + emploi`, comme le tableur, et l'emploi suit la population par défaut (doc 8.2.3), ce qui compte deux fois leur croissance ; la répartition des flux est la même pour tous les modes (le tableur la donne par mode).
- Domicile-travail seul.
- Les limites de chaque levier demandé s'appliquent aussi.

## Bus au gaz

Comme la feuille `Scénario global transport`, qui applique à chaque motorisation sa propre consommation et n'applique pas les biocarburants au gaz, la projection sépare dans le facteur thermique des bus la part du gaz (colonne `bus_thermal_gas_emission_share` du jeu `transport-personnes`, au facteur OMINEA de chaque carburant ; Île-de-France 13,9 %). Cette part suit la consommation des poids lourds au gaz de la SNBC3 (feuille Transports, ligne 164), sans biocarburants ; le reste suit la consommation du diesel et les biocarburants du diesel. Cas de test : moitié gaz, diesel −10 %, gaz −50 %, biocarburants +20 points : facteur thermique × (0,5 × 0,9 × 0,8 + 0,5 × 0,5) = × 0,61. Les voitures au gaz restent comptées avec l'essence et le diesel : la SNBC3 de leur consommation n'est pas dans le paquet.
