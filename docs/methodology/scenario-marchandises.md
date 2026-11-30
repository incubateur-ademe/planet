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

`evolutionPopulation` est une variation relative : `0.05` pour une hausse de 5 %, `-0.05` pour une baisse de 5 %, au moins `-1`. Elle est saisie ; la documentation (8.1.3 et 8.2.3) propose par défaut la projection de l'Insee, absente du paquet. Le facteur est renvoyé sans arrondi. `reduction` et `steps` ne changent pas.

La baisse de consommation des poids lourds, le mix électrique et l'incorporation de biocarburants, que la documentation (8.2.3) projette aussi, ne le sont pas encore : `limits` l'annonce.

## Cas de test chiffré

Une région à 1 000 000 t.km routières, un parc à 25 % de véhicules à zéro émission, un facteur thermique de 0,08 et un facteur électrique de 0,0467 kgCO2e/t.km, soit un facteur moyen de 0,071675. Sobriété 10 %, report 10 % vers le ferroviaire et 5 % vers le fluvial, écoconduite à 100 % sans hausse du chargement (baisse de 10 %), électrification de 20 points.

| Étape | Émissions | Réduction de l'étape | Cumul |
|---|---|---|---|
| Départ | 71,675 | | |
| Sobriété logistique | 64,5075 | 7,17 | 7,17 |
| Report modal | 58,1468 | 6,36 | 13,53 |
| Efficacité | 52,4799 | 5,67 | 19,2 |
| Électrification | 47,7409 | 4,74 | 23,93 |

Total : 23,93 tCO2e évitées, contre 28,06 en additionnant les quatre leviers seuls (7,17 + 7,07 + 7,17 + 6,66). Les 4,13 tCO2e d'écart sont les t.km et les facteurs que les premiers leviers ont déjà réduits.

Avec `evolutionPopulation` de 0,05 : facteur 1,05, émissions projetées 50,13 tCO2e, réduction nette 21,55 tCO2e.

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

## Limites

- Sans bloc `projection`, l'estimation est à date. Avec le bloc, seule la population est projetée : la baisse de consommation des poids lourds, le mix électrique, les biocarburants et le hors périmètre (transport non routier) restent constants.
- Niveau région seulement.
- Les limites de chaque levier demandé s'appliquent aussi.
