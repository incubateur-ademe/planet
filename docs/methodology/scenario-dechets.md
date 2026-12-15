# Scénario Déchets : combinaison des leviers

Identifiant : `scenario_dechets`. Niveaux : région, département et EPCI. Fonction : `createCombiner` (`createDefaultCombiner`). Estimation à date, avec une projection de la population en option.

## Principe

Les leviers s'appliquent dans l'ordre de la figure 8-6 de la documentation fonctionnelle (juin 2026) : changement de mode de traitement, puis sobriété. Chaque levier transforme l'état des déchets (tonnes stockées et incinérées de chaque type, avec leurs facteurs d'émission) ; le suivant part de l'état laissé par le précédent. Le premier levier de la chaîne donne donc son résultat seul, les suivants retirent moins : ils ne comptent pas deux fois les mêmes tonnes.

```
S0 = tonnes lues pour le territoire
E0 = émissions(S0)
S1 = changementDeTraitement(S0)    stockées × (1 − p_si − p_sv) ; incinérées × (1 − p_iv) + stockées × p_si
S2 = sobriété(S1)                  tonnes × (1 − réduction), par mode
réduction = E0 − émissions(S2)
```

Une réduction par étape (`steps`) est la différence des émissions avant et après l'étape. Les valeurs sont arrondies à deux décimales : la somme des étapes arrondies peut différer d'un centième du total arrondi.

## Projection de la population (en option)

Le bloc `projection` applique, après les leviers, l'évolution de la population des sites de traitement (feuille `Scénario global Déchets`, doc 8.2.6). Il exige `anneeHorizon` (2023 à 2050, par exemple `2030`), l'année à laquelle la population saisie se rapporte, renvoyée dans `projection.horizonYear` :

`projection.steps` détaille la projection comme la figure 8-6 de la documentation : une seule étape, `population`, dont `reduction` (négative quand la population augmente) vaut `émissions après les leviers − projectedEmissions`.

```
S3 = S2 × (1 + évolutionPopulation)         tonnes stockées et incinérées
émissions projetées = émissions(S3)
réduction nette = E0 − émissions(S3)
```

`evolutionPopulation` est une variation relative : `0.05` pour une hausse de 5 %, `-0.05` pour une baisse de 5 %, au moins `-1`. Elle vaut `pop future ÷ pop actuelle − 1` du tableur. Elle est saisie ; la documentation propose par défaut la projection de l'Insee à l'échelle du département, absente du paquet. Le facteur `1 + évolution` est renvoyé sans arrondi. `reduction` et `steps` ne changent pas : la projection est un résultat à part.

## Cas de test chiffré

1 000 t stockées (412 kgCO2e/t) et 500 t incinérées (374), `p_si` 0,2, `p_sv` 0,1, `p_iv` 0,1, sobriété commune de 0,1.

| Étape | Tonnes stockées | Tonnes incinérées | Émissions | Réduction de l'étape |
|---|---|---|---|---|
| Départ | 1 000 | 500 | 599 | |
| Changement de mode | 700 | 650 | 531,5 | 67,5 |
| Sobriété | 630 | 585 | 478,35 | 53,15 |

Total : 120,65 tCO2e évitées, contre 127,4 en additionnant les deux leviers seuls (67,5 + 59,9). Les 6,75 tCO2e d'écart sont les tonnes déjà valorisées ou déplacées par le premier levier, que la sobriété seule comptait encore.

Avec `evolutionPopulation` de 0,05 : facteur 1,05, tonnes 661,5 et 614,25, émissions projetées 502,27 tCO2e, réduction nette 96,73 tCO2e.

## Choix faits

| # | Choix | Source ou statut |
|---|---|---|
| 1 | L'ordre est celui de la figure 8-6 : changement de mode, puis sobriété, quelle que soit la place des blocs dans la requête | documentation fonctionnelle (juin 2026), figure 8-6 ; feuille `Scénario global Déchets` |
| 2 | Un bloc de levier absent laisse le levier inactif ; sans aucun bloc, la réduction est nulle | choix de conception, non validé |
| 3 | Le déplacement du stockage vers l'incinération n'a lieu que si les deux facteurs sont connus | choix 4 de `dechets-mode-de-traitement/methodology.md` |
| 4 | Le statut est le plus faible des deux leviers à ce niveau ; les limites sont celles des leviers demandés et l'absence de projection | recommandation d'affichage de la documentation (10.6) |
| 5 | Les formes « % × valeur » du Scénario global sont lues « (1 − %) × valeur » | correction 4 de `docs/methodology/formula-corrections.md` |
| 6 | Avec une réduction commune, le résultat est celui du Scénario global (« Tonne initial × % de réduction », puis répartition selon les parts après changement de mode) ; avec une réduction par mode, chaque réduction s'applique aux tonnes du mode après le changement | la feuille n'a qu'un seul pourcentage ; choix de conception, non validé |
| 7 | La limite « Deux leviers cumulés » du levier de sobriété n'est pas reprise : la combinaison calcule ce cumul | choix de conception, non validé |
| 8 | L'évolution de la population est une variation relative d'au moins −1, saisie par la collectivité | 8.2.6 : la population future ne peut être négative ; valeur par défaut de l'Insee absente du paquet |

## Limites

- Inventaire à date : la part des leviers compte l'incinération avec récupération d'énergie (R1), que les inventaires rangent en général dans le secteur de l'énergie. Si c'est le cas de l'inventaire lu ou saisi, le hors périmètre déduit est sous-estimé d'autant : région 84, 565 885 tCO2e d'incinération R1 sur 814 650 ; à Grenoble-Alpes Métropole, le hors périmètre déduit des observatoires (2024) est de −25 706,56 tCO2e. La limite est annoncée dans l'hypothèse `inventoryAtDate` ; le classement n'est pas vérifié pour le CITEPA ni pour les observatoires.
- Sans bloc `projection`, l'estimation est à date : ni la population ni les hypothèses nationales ne sont projetées. Avec le bloc, seule la population l'est : les facteurs d'émission des sites, les déchets hors ménagers, les eaux usées et la captation du méthane restent constants.
- Les tonnes sont celles des sites de traitement du territoire (hypothèse `wasteScope`), pas celles qu'il produit.
- Les limites de chaque levier demandé s'appliquent aussi.
