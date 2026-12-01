# Scénario Résidentiel : combinaison des leviers

Identifiant : `scenario_residentiel`. Niveaux : région, département et EPCI. Estimation à date, avec une projection de la surface habitée en option.

## Principe

Les leviers s'appliquent dans l'ordre de la feuille `SG Résidentiel` du tableur : rénovation, changement du système de chauffage, sobriété. Chaque levier transforme l'état du parc, la consommation en MWh de chaque vecteur (électricité, gaz naturel, fioul, GPL, chaleur de réseau, et le bois que le changement de système peut introduire) ; le suivant part de l'état laissé par le précédent. Les facteurs d'émission restent ceux du départ (le bois est à zéro, les émissions étant comptées au prélèvement).

```
S0 = consommation du territoire par vecteur
S1 = rénovation(S0)                  consommation chauffage et ECS − énergie évitée (35 % pour les logements d'avant 1971, plafond BBC pour les collectifs d'après 1971) × part du parc rénové
S2 = changement de système(S1)       énergie utile répartie selon les parts cibles, divisée par les rendements cibles
S3 = sobriété(S2)                    toutes les consommations × (1 − ménages × baisse)
réduction = émissions(S0) − émissions(S3)
```

Les parts cibles du changement de système non précisées sont résolues sur l'état **après la rénovation** : le mix actuel de l'énergie utile est celui de la consommation restante.

## Projection de la surface habitée (en option)

Le bloc `projection` applique, après les leviers, l'évolution de la surface habitée à toutes les consommations, comme la feuille `SG Résidentiel` (« Evolution de la surface habitée, croisement des hypothèses d'évolutions de population et de m² par habitant ») :

```
S4 = S3 × (1 + evolutionPopulation) × (1 + evolutionSurfaceParHabitant)
émissions projetées = émissions(S4)       réduction nette = E0 − émissions(S4)
```

`evolutionPopulation` est requise (variation relative, au moins `-1`) ; `evolutionSurfaceParHabitant` est facultative et vaut 0 par défaut. Elles sont saisies : la documentation propose par défaut l'évolution de la population de l'Insee, absente du paquet. Le résultat ajoute `projection` : `populationFactor`, `surfaceFactor` (si saisi), `projectedEmissions` et `netReduction`. `reduction` et `steps` ne changent pas.

Les facteurs d'émission (mix électrique, mix gazier, réseaux de chaleur) et l'effet rebond que le tableur projette aussi ne le sont pas : `limits` l'annonce.

## Cas de test chiffré

Un territoire à 1 000 MWh d'électricité, 2 000 de gaz, 500 de fioul, 100 de GPL et 300 de chaleur (0,1 kgCO2e/kWh), logements tous éligibles à la rénovation. Rénovation de 50 % du parc ; parts cibles 50 % électricité, 20 % gaz, 0 % fioul, 10 % bois, 20 % chaleur ; sobriété de 20 % pour 50 % des ménages.

| Étape | Réduction | Cumul | Levier seul |
|---|---|---|---|
| Départ | 624,17 tCO2e | | |
| Rénovation | 98,9 | 98,9 | 98,9 |
| Changement de système | 287,67 | 386,56 | 346,91 |
| Sobriété | 23,76 | 410,32 | 62,42 |

Les trois leviers seuls donneraient 508,23 tCO2e. Valeurs recalculées de façon indépendante du code.

Avec une projection de +5 % de population : émissions projetées 224,54 tCO2e (213,84 × 1,05), réduction nette 399,63 ; avec en plus +2 % de m² par habitant : 229,03 et 395,14.

## Choix faits

| # | Choix | Source ou statut |
|---|---|---|
| 1 | L'ordre est celui de la feuille `SG Résidentiel` | tableur, lignes 28 à 34 |
| 2 | Un bloc absent laisse le levier inactif | choix de conception, non validé |
| 3 | Les parts cibles non précisées sont résolues après la rénovation | choix de conception, non validé |
| 4 | Les facteurs d'émission ne varient pas : le tableur prévoit l'évolution du mix électrique, du mix gazier et des réseaux de chaleur | à arbitrer |
| 5 | Si la rénovation et le changement de système sont demandés ensemble, l'hypothèse de la rénovation `nationalHeatingShares` est annoncée sous le nom `renovationNationalHeatingShares` | choix de conception, non validé |
| 6 | Les surfaces de logements ne sont lues qu'avec la rénovation | choix de conception |
| 7 | La surface habitée multiplie toutes les consommations, sans distinguer les usages qui n'en dépendent pas | feuille `SG Résidentiel` ; à arbitrer |

## Limites

- Projection limitée à la surface habitée : le tableur prévoit aussi le mix électrique, le mix gazier, la décarbonation des réseaux de chaleur et l'effet rebond.
- Le hors périmètre résidentiel (fuites de gaz fluoré, produits domestiques, engins domestiques) n'est pas renvoyé.
- Les limites de chaque levier s'appliquent aussi.
