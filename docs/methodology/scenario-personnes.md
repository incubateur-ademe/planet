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

Le tableur projette les passagers.km domicile-travail par catégorie de flux (résidents, extérieurs, frontaliers) avec l'évolution du nombre d'actifs et de l'emploi ; le paquet n'a pas ces flux et multiplie par la seule population, ce que `limits` annonce. La baisse de consommation, les biocarburants et le mix électrique ne sont pas projetés.

## Paramètres

`fractionFerroviaireTransportsCollectifs` se saisit **une fois**, au niveau de `parameters`, et vaut pour les quatre leviers (24 % hors Île-de-France, 82 % en Île-de-France par défaut). Un bloc de levier qui le contient est refusé (`unknown_parameter`). Les autres paramètres sont ceux du levier du même nom, dans les blocs `sobrieteDeplacements`, `reportModal`, `efficacite` et `electrification`, tous facultatifs.

## Cas de test chiffré

Un territoire à 1 000 000 passagers.km par semaine en voiture (0,14 kgCO2e/véhicule.km) et 500 000 en transport collectif (bus à 0,8 kgCO2e/véhicule.km), part ferroviaire de 25 %, parc thermique à 90 % pour la voiture (0,15) et pour le bus (0,85). Sobriété 10 % ; report 10 % vers le transport collectif, 5 % vers les modes actifs, 20 % du transport collectif vers les modes actifs ; écoconduite voiture à 100 %, hausse d'occupation des bus de 25 % ; électrification de 50 % des voitures et 40 % des bus.

| Étape | Réduction de l'étape | Cumul | Levier seul |
|---|---|---|---|
| Sobriété des déplacements | 687,88 | 687,88 | 687,88 |
| Report modal | 703,89 | 1 391,77 | 782,1 |
| Efficacité | 680,43 | 2 072,2 | 834,24 |
| Électrification | 2 177,18 | 4 249,38 | 3 135,2 |

Départ : 6 878,8 tCO2e. Total : 4 249,38 tCO2e évitées, contre 5 439,42 en additionnant les quatre leviers seuls. Valeurs recalculées de façon indépendante du code.

Avec une projection de +5 % de population : émissions projetées 2 760,89 tCO2e (2 629,42 × 1,05), réduction nette 4 117,91.

## Choix faits

| # | Choix | Source ou statut |
|---|---|---|
| 1 | L'ordre est celui du tableau de combinaison, quelle que soit la place des blocs dans la requête | feuille `Scénario global transport`, lignes 34 à 40 |
| 2 | Un bloc de levier absent laisse le levier inactif ; sans aucun bloc, la réduction est nulle | choix de conception, non validé |
| 3 | La part ferroviaire est saisie une fois pour le scénario | choix de conception, non validé |
| 4 | Un seul pourcentage de réduction des déplacements pour la voiture et le transport collectif, comme le levier : la documentation (7.3.2.1) parle d'un paramètre global « tous modes de transports confondus », que les formes du scénario global appliquent à chaque mode ; les deux-roues sont hors périmètre | documentation fonctionnelle 7.3.2.1 |
| 5 | Les deux-roues motorisés restent hors périmètre | documentation fonctionnelle p. 58 |
| 7 | La projection multiplie les passagers.km par la seule population, sans emploi ni catégories de flux | feuille `Scénario global transport` ; à arbitrer |
| 6 | Les limites communes (périmètre, part du ferré, deux-roues, facteur des voitures) sont reprises du levier d'efficacité et toujours annoncées | choix de conception, non validé |

## Limites

- Sans bloc `projection`, estimation à date. Avec le bloc, seule la population est projetée : ni l'emploi, ni la consommation, ni les biocarburants, ni le mix électrique.
- Domicile-travail seul.
- Les limites de chaque levier demandé s'appliquent aussi.
