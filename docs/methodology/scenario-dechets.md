# Scénario Déchets : combinaison des leviers

Identifiant : `scenario_dechets`. Niveaux : région, département et EPCI. Fonction : `createCombiner` (`createDefaultCombiner`). Estimation à date, sans projection dans le temps.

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

## Cas de test chiffré

1 000 t stockées (412 kgCO2e/t) et 500 t incinérées (374), `p_si` 0,2, `p_sv` 0,1, `p_iv` 0,1, sobriété commune de 0,1.

| Étape | Tonnes stockées | Tonnes incinérées | Émissions | Réduction de l'étape |
|---|---|---|---|---|
| Départ | 1 000 | 500 | 599 | |
| Changement de mode | 700 | 650 | 531,5 | 67,5 |
| Sobriété | 630 | 585 | 478,35 | 53,15 |

Total : 120,65 tCO2e évitées, contre 127,4 en additionnant les deux leviers seuls (67,5 + 59,9). Les 6,75 tCO2e d'écart sont les tonnes déjà valorisées ou déplacées par le premier levier, que la sobriété seule comptait encore.

## Choix faits

| # | Choix | Source ou statut |
|---|---|---|
| 1 | L'ordre est celui de la figure 8-6 : changement de mode, puis sobriété, quelle que soit la place des blocs dans la requête | documentation fonctionnelle (juin 2026), figure 8-6 ; feuille `Scénario global Déchets` |
| 2 | Un bloc de levier absent laisse le levier inactif ; sans aucun bloc, la réduction est nulle | choix de conception, non validé |
| 3 | Le déplacement du stockage vers l'incinération n'a lieu que si les deux facteurs sont connus | choix 4 de `dechets-mode-de-traitement/methodology.md` |
| 4 | Le statut est le plus faible des deux leviers à ce niveau ; les limites sont celles des leviers demandés et l'absence de projection | recommandation d'affichage de la documentation (10.6) |
| 5 | Les formes « % × valeur » du Scénario global sont lues « (1 − %) × valeur » | correction 4 de `docs/methodology/formula-corrections.md` |

## Limites

- Estimation à date : ni la population ni les hypothèses nationales ne sont projetées.
- Les tonnes sont celles des sites de traitement du territoire (hypothèse `wasteScope`), pas celles qu'il produit.
- Les limites de chaque levier demandé s'appliquent aussi.
