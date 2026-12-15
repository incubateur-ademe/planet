# Scénario Résidentiel : combinaison des leviers

Identifiant : `scenario_residentiel`. Niveaux : région, département et EPCI. Estimation à date, avec une projection de la surface habitée en option.

## Principe

Les leviers s'appliquent dans l'ordre de la feuille `SG Résidentiel` du tableur : rénovation, changement du système de chauffage, sobriété. Chaque levier transforme l'état du parc, la consommation en MWh de chaque vecteur (électricité, gaz naturel, fioul, GPL, chaleur de réseau, et le bois que le changement de système peut introduire) ; le suivant part de l'état laissé par le précédent. Les facteurs d'émission restent ceux du départ (le bois est à zéro, les émissions étant comptées au prélèvement).

```
S0 = consommation du territoire par vecteur
S1 = rénovation(S0)                  consommation chauffage et ECS − énergie évitée (35 % pour les logements d'avant 1971, plafond BBC pour les collectifs d'après 1971) × part du parc rénové
S2 = changement de système(S1)       énergie utile du chauffage et de l'ECS de S1 répartie selon les parts cibles, divisée par le rendement du vecteur (un seul par vecteur, équation 8)
S3 = sobriété(S2)                    toutes les consommations × (1 − ménages × baisse)
réduction = émissions(S0) − émissions(S3)
```

Les parts cibles du changement de système non précisées sont résolues sur l'état **après la rénovation** : le mix actuel de l'énergie utile est celui du chauffage et de l'ECS restants. Le chauffage et l'ECS de S1 valent la consommation de S1 moins les autres usages de S0 (consommation de S0 × (1 − part nationale du chauffage et de l'ECS)) : la rénovation ne retire que du chauffage et de l'ECS, les autres usages restent ceux du départ.

## Projection de la surface habitée (en option)

Le bloc `projection` applique, après les leviers, l'évolution de la surface habitée à toutes les consommations (feuille `SG Résidentiel`, « Evolution de la surface habitée, croisement des hypothèses d'évolutions de population et de m² par habitant »). C'est la forme du tableur quand la surface baisse (`C × S futur ÷ S actuel`). Quand elle augmente, le tableur garde la consommation des leviers et y ajoute celle des logements neufs, au niveau RE2020. Le paquet ignore les logements neufs, par décision de l'équipe, et met toute la consommation à l'échelle : les m² nouveaux prennent l'intensité du parc existant, ce qui surestime les émissions projetées.

```
facteur de surface habitée = 1 ÷ (1 + densificationResidents) + evolutionPopulation ÷ (1 + densificationNouveauxArrivants)   si la population augmente
                            = (1 + evolutionPopulation) ÷ (1 + densificationResidents)                                  sinon
S4 = S3 × facteur de surface habitée
émissions projetées = émissions(S4)       réduction nette = E0 − émissions(S4)
```

C'est la forme du tableur (formes E250:J252) : la surface par habitant future vaut l'actuelle ÷ (1 + densification), pour les résidents et pour les nouveaux habitants. `evolutionPopulation` est requise (variation relative, au moins `-1`) ; `densificationResidents` est facultative et vaut 0 par défaut ; `densificationNouveauxArrivants` vaut par défaut `densificationResidents` (ligne 253 : « Les deux valeurs peuvent être prises égales par défaut »). Une densification négative modélise la décohabitation ; elle doit rester supérieure à −1. Ces valeurs sont saisies : la documentation propose par défaut l'évolution de la population de l'Insee, absente du paquet. Le résultat ajoute `projection` : `populationFactor`, `habitedSurfaceFactor` (si une densification est saisie, à 6 décimales), `projectedEmissions` et `netReduction`. Depuis le 2026-12-02, la densification remplace `evolutionSurfaceParHabitant`, qui multipliait par `1 + évolution` au lieu de diviser par `1 + densification` et ne distinguait pas les nouveaux habitants. `reduction` et `steps` ne changent pas.

Les évolutions de facteur d'émission et l'effet rebond que le tableur projette aussi (feuille `SG Résidentiel`, bloc « Evolution structurelle ») se **saisissent** dans `projection`. Le mix gazier suit la SNBC3 (run 3) : paramètre d'évolution nationale, « fixé par la méthode » (feuille `Scénario global structure`, A54), il ne se saisit pas. Le mix électrique et les réseaux de chaleur n'ont pas de série nationale publiée sous cette forme et se saisissent :

```
projection: {
  evolutionPopulation: 0.05,
  anneeHorizon: 2030,
  decarbonationElectricite: 0.26,
  reductionFacteurChaleur: 0.1,
  effetRebond: 0.05
}
```

`anneeHorizon` est obligatoire dans `projection` (2023 à 2050), même sans mix saisi ; elle est renvoyée dans `projection.horizonYear`.

**Mix gazier de la SNBC3** : la baisse du facteur du gaz est lue dans la SNBC3 (run 3, jeu `snbc3-hypotheses-nationales`) : `part de biométhane à l'horizon − part de 2023` (3 % en 2023, 11 % en 2030, 20 % en 2035, 35 % en 2040, 54 % en 2045, 95 % en 2050, interpolée), soit la formule du tableur `FE gaz × (1 − (part future − part actuelle))` avec la part actuelle de 2023 (choix non validé). Cas de test chiffré, région 84 avec la sobriété à 0,9 : 2030, 0,08 × 0,9 × 11 549 396 MWh × 0,201168 = 167 282,56 tCO2e retranchés. Depuis la 0.3.0, `decarbonationGaz` est refusé (`unknown_parameter`) ; le mix électrique et les réseaux de chaleur restent saisis.

Dans l'ordre du tableur (surface, mix électrique, mix gazier, réseaux de chaleur, effet rebond) : la consommation restante après les leviers est mise à l'échelle de la surface, puis majorée de l'effet rebond calculé sur la consommation des leviers, avant mise à l'échelle, comme la feuille `SG Résidentiel` (« C effet rebond = C leviers × % ») : `consommation des leviers × (facteur de surface + effetRebond)` ; +50 % d'habitants et 10 % de rebond multiplient les émissions par 1,6, et non par 1,65. Ensuite, les facteurs de l'électricité, du gaz et de la chaleur sont multipliés par `1 − baisse` ; les facteurs du fioul, du GPL et du bois ne changent pas. La baisse de l'électricité est une valeur unique à l'année d'horizon, par rapport à 2023, de 0 à 1.

Cas de test chiffré, région 84 avec la sobriété à 0,9 : électricité à 2032 (0,26) retranche 0,26 × 0,9 × 18 560 404 MWh × 0,0349806 = 151 925,46 tCO2e ; gaz (0,12) 0,12 × 0,9 × 11 549 396 MWh × 0,201168 = 250 923,84 tCO2e ; un effet rebond de 10 % multiplie les émissions projetées par 1,1. Les bâtiments neufs (consommation RE2020, part des vecteurs) du tableur ne sont pas modélisés.

`projection.steps` détaille la projection comme les barres de la figure 8-3 de la documentation, une étape par évolution appliquée et dans cet ordre : `habited_surface` (population et densification), `electricity_gas_mix` (mix électrique et gazier ensemble, comme la figure ; toujours, le gaz ayant la SNBC3 par défaut), `heat_networks` (si `reductionFacteurChaleur` est saisi), `rebound_effect` (si `effetRebond` est saisi). Chaque étape donne `reduction` (positive quand les émissions baissent, négative quand elles montent) et `cumulativeReduction`, comptées à partir des émissions après les leviers ; la dernière vaut `émissions après les leviers − projectedEmissions`. Chaque étape est l'écart entre deux états cumulés : la surface seule, puis la surface et les mix électrique et gazier, et ainsi de suite jusqu'à l'effet rebond ; l'attribution suit cet ordre, qui est celui de la figure. Cas de test : un effet rebond de 10 % sans autre évolution donne une étape de − 10 % des émissions après les leviers.

`emissionsHorsPerimetre` (tCO2e par an, ≥ 0, facultatif) saisit les émissions résidentielles hors périmètre (fuites de gaz fluorés, produits d'entretien, compost), que la feuille `SG Résidentiel` (ligne 270) dit proportionnelles à la population : `projectedOutOfScopeEmissions = saisie × (1 + evolutionPopulation)`, sans les m² par habitant ni les mix, et `projectedTotalEmissions` les additionne à `projectedEmissions` ; `netReduction` ne change pas.

## Cas de test chiffré

Un territoire à 1 000 MWh d'électricité, 2 000 de gaz, 500 de fioul, 100 de GPL et 300 de chaleur (0,1 kgCO2e/kWh), logements tous éligibles à la rénovation. Rénovation de 50 % du parc ; parts cibles 50 % électricité, 20 % gaz, 0 % fioul, 10 % bois, 20 % chaleur ; sobriété de 20 % pour 50 % des ménages.

| Étape | Réduction | Cumul | Levier seul |
|---|---|---|---|
| Départ | 624,17 tCO2e | | |
| Rénovation | 98,9 | 98,9 | 98,9 |
| Changement de système | 265,8 | 364,69 | 322,18 |
| Sobriété | 25,95 | 390,64 | 62,42 |

Les trois leviers seuls donneraient 483,5 tCO2e. Valeurs du test `combine-residential-levers.spec.ts`.

Avec une projection de +5 % de population : émissions projetées 245,21 tCO2e (233,53 × 1,05), réduction nette 378,96 ; avec en plus 10 % de densification : 233,53 × 1,05 ÷ 1,1 = 222,91 et 401,25.

## Choix faits

| # | Choix | Source ou statut |
|---|---|---|
| 1 | L'ordre est celui de la feuille `SG Résidentiel` | tableur, lignes 28 à 34 |
| 2 | Un bloc absent laisse le levier inactif | choix de conception, non validé |
| 3 | Les parts cibles non précisées sont résolues après la rénovation | choix de conception, non validé |
| 4 | Les facteurs de l'électricité, du gaz et des réseaux de chaleur évoluent par la projection ; ceux du fioul, du GPL et du bois ne changent pas | feuille `SG Résidentiel`, bloc « Evolution structurelle » ; documentation 8.2.2 |
| 5 | Si la rénovation et le changement de système sont demandés ensemble, l'hypothèse de la rénovation `nationalHeatingShares` est annoncée sous le nom `renovationNationalHeatingShares` | choix de conception, non validé |
| 6 | Les surfaces de logements ne sont lues qu'avec la rénovation | choix de conception |
| 7 | La surface habitée multiplie toutes les consommations, sans distinguer les usages qui n'en dépendent pas ni ajouter les logements neufs | approximation du paquet : forme du tableur quand la surface baisse ; quand elle augmente, le tableur ajoute les logements neufs au niveau RE2020, que le paquet ignore |
| 8 | Après la rénovation, le changement de système part du chauffage et de l'ECS restants (consommation moins les autres usages du départ), et non de la part nationale appliquée à la consommation restante | cohérence avec la rénovation, qui ne retire que du chauffage et de l'ECS ; le tableur ne dit pas sur quel état prendre l'énergie utile |

## Limites

- Projection : surface habitée et évolutions saisies (mix électrique, mix gazier, réseaux de chaleur, effet rebond) ; **l'effet rebond s'applique à toute la consommation restante**, alors que le tableur le rattache aux logements rénovés ; les bâtiments neufs ne sont pas projetés ; le hors périmètre ne l'est que s'il est saisi (`emissionsHorsPerimetre`), avec la population.
- Le hors périmètre résidentiel (fuites de gaz fluoré, produits domestiques, engins domestiques) n'est pas dans les données du paquet : il se saisit, ou se déduit de `inventaireADate`.
- Avec l'inventaire du CITEPA, le hors périmètre déduit compare l'inventaire à la part des leviers sans l'électricité ni la chaleur des réseaux, que le secteur Résidentiel du CITEPA range dans son secteur Energie ; ces émissions sont renvoyées dans `inventoryAtDate.notInInventoryEmissions`. Région 84 : 779 836,85 tCO2e, hors périmètre de 2 539 624,48 tCO2e au lieu de 1 759 787,63.
- Le tertiaire n'est pas couvert ; ni les effets du climat sur les consommations, ni les interactions entre logement et UTCATF (artificialisation par les logements neufs) ne sont modélisés.
- Les limites de chaque levier s'appliquent aussi.
