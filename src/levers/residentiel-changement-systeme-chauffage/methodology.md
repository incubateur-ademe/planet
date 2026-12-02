# Résidentiel, changement du système de chauffage

Identifiant : `residentiel_changement_systeme_chauffage`. Niveaux : région, département et EPCI, tous `workaround`. Le levier est une approximation : l'énergie de chauffage par territoire (CEREN, non ouvert) est remplacée par une part nationale du SDES (choix 1). Seuls les vecteurs dont le rendement est sourcé sont calculés : le GPL n'est ni source ni cible (choix 5). Métropole seule, comme `residentiel_sobriete`.

## Formule

```
E_v  = C_v × part_chauffage_ECS_v              énergie finale actuelle de chauffage et d'ECS
U    = Σ_v E_v × η_v                          énergie utile, conservée
E'_v = U × s'_v ÷ η_v                         énergie finale cible
Émissions évitées (tCO2e/an) = Σ_v (E_v − E'_v) × FE_v

v : électricité (PAC comprises), gaz naturel, fioul domestique, bois, chaleur commercialisée
```

| Terme | Sens | Unité |
|---|---|---|
| `C_v` | consommation résidentielle du vecteur, tous usages, lue comme dans `residentiel_sobriete` | MWh |
| `part_chauffage_ECS_v` | part nationale du chauffage et de l'eau chaude sanitaire dans cette consommation (SDES 2024) ; la documentation (p. 51) range les deux usages sous les leviers Rénovation et Changement de système | fraction |
| `s'_v` | part cible du vecteur dans l'énergie utile, saisie ou, si elle n'est pas précisée, déduite (choix 6) ; les cinq font 100 % | fraction |
| `η_v` | rendement moyen du chauffage avec ce vecteur, un seul par vecteur (documentation, équation 8, p. 55) : celui du parc existant (ADEME, p. 156) | fraction |
| `FE_v` | facteur d'émission du vecteur ; la chaleur : moyenne pondérée des réseaux du territoire | kgCO2e/kWh |

La cellule « Formule » du tableur est vide (« Réduction GES = ») : la formule est lue dans ses commentaires (`Residentiel_ChgtSyst!B13` : l'énergie livrée est « rapportée à une quantité d'énergie utile par multiplication par l'efficacité énergétique » ; `B15` : le levier ne modifie pas l'énergie utile totale, la part d'un système modifie celle des autres).

## Entrées

| Entrée | Unité | Bornes |
|---|---|---|
| `fractionCibleElectricite` | fraction | 0 à 1 |
| `fractionCibleGazNaturel` | fraction | 0 à 1 |
| `fractionCibleFioul` | fraction | 0 à 1 |
| `fractionCibleBois` | fraction | 0 à 1 |
| `fractionCibleReseauChaleur` | fraction | 0 à 1 |

Les cinq sont facultatives. Une part non précisée garde sa proportion actuelle de l'énergie utile : elle partage avec les autres parts non précisées ce que les parts données laissent, jusqu'à 100 % (choix 6). Sans aucune part, la cible est le mix actuel et le levier n'évite rien. Les parts données ne dépassent pas 100 %. Les cinq données peuvent faire moins de 100 % : la documentation (8.2.5) modélise ainsi l'effacement dû à l'autoconsommation locale, la part manquante ne consommant plus d'énergie du réseau ni de combustible. Une seule part non précisée prend tout le reste. Plusieurs parts non précisées dont l'usage actuel est nul (par exemple le bois et un réseau de chaleur absent) ne peuvent pas se partager un reste : `invalid_request`.

## Constantes

| Constante | Valeur | Source |
|---|---|---|
| Part du chauffage et de l'ECS, électricité | 46,7 % | SDES Conso_usage 2024, TWh PCI : (34,459 + 10,551 + 22,921 + 1,419) ÷ (136,459 + 11,970) |
| Part du chauffage et de l'ECS, gaz naturel | 92,6 % | (81,258 + 12,973) ÷ 101,763 |
| Part du chauffage et de l'ECS, fioul | 100 % | (25,893 + 3,317) ÷ 29,210 |
| Part du chauffage et de l'ECS, chaleur | 100 % | (13,401 + 1,308) ÷ 14,709 |
| Part du chauffage et de l'ECS, bois | 0 | documentation, pp. 52-53 (choix 3) |
| Rendements | gaz 75 %, fioul 75 %, bois 70 %, électricité 95 %, chaleur 1 | un seul par vecteur, « rendement moyen du chauffage avec ce vecteur » (documentation, équation 8, p. 55 ; `Residentiel_ChgtSyst!B15`, « un seul coefficient utilisé ») : valeurs du parc existant, ADEME, Rénovation performante par étapes, p. 156 ; chaleur : `Residentiel_ChgtSyst` |
| FE électricité, gaz, fioul | comme `residentiel_sobriete` | `src/domain/emission-factors.ts` |
| FE bois | 0 | documentation, p. 52 : émissions comptées au prélèvement |

## Données

Aucun jeu propre : la consommation vient de `src/application/residential-consumption/` (jeux de `residentiel_sobriete` et du parc `residentiel-logements` à l'EPCI), la chaleur et son facteur des réseaux du territoire.

## Choix faits

| # | Choix | Source ou statut |
|---|---|---|
| 1 | Énergie de chauffage et d'ECS = consommation du territoire × part nationale du chauffage et de l'ECS par vecteur | interprétation nouvelle, remplace le CEREN non ouvert (`Residentiel_ChgtSyst!G28`) ; suppose le même usage partout ; chauffage et ECS : documentation, p. 51, et `Données_Parc_habitation!A6` (consommations « Renov ») ; la climatisation n'est pas comptée |
| 2 | Un seul rendement par vecteur, celui du parc existant : le gain vient du changement de vecteur, pas du remplacement d'un appareil par un plus récent du même vecteur | documentation, équation 8, p. 55 (« rendement moyen du chauffage avec ce vecteur ») ; `Residentiel_ChgtSyst!B15` ; la p. 156 de l'ADEME donne aussi des rendements rénovés, non retenus ; depuis le 2026-12-01 (deux rendements auparavant) |
| 3 | Bois : consommation de base 0, part cible acceptée, FE 0, rendement 70 % | limite reconnue par la documentation (pp. 52-53) ; 70 % est la valeur du parc existant (p. 156) |
| 4 | Pompes à chaleur confondues avec l'électricité, un seul rendement de 95 % | `Residentiel_ChgtSyst!B15` : « un seul coefficient utilisé » ; le tableau CSTB est inaccessible |
| 5 | GPL ni source ni cible, sa consommation n'est pas modifiée | aucune valeur de rendement du GPL dans la p. 156 ; on ne calcule que ce qui est sourcé |
| 6 | Une part cible non précisée vaut sa part actuelle de l'énergie utile, rapportée à ce que les parts données laissent ; le mix actuel est estimé avec les parts nationales (choix 1), le bois à 0 | la documentation (p. 55) donne le mix actuel par défaut sans dire comment répartir le reste ; `Residentiel_ChgtSyst!B15` : la somme vaut 100 % ; interprétation nouvelle, renvoyée dans `appliedAssumptions.unspecifiedTargetShares` |
| 7 | Territoire sans réseau : facteur de la chaleur nul | comme `residentiel_sobriete` (choix 15) ; un passage au réseau n'y coûte rien |
| 8 | Énergie utile nulle : 0 tCO2e évité | choix de conception, non validé |
| 9 | Année 2024, climat réel, PCI | SDES |

## Cas de test

| Entrée | Résultat |
|---|---|
| 1 000 MWh de fioul passent au gaz | 67,1 tCO2e |
| 1 000 MWh de fioul passent à l'électricité | 240,66 tCO2e |
| 1 000 MWh de fioul passent au bois | 268,27 tCO2e |
| 1 000 MWh de gaz restent au gaz | 0 tCO2e |
| 1 000 MWh de gaz passent au fioul | −62,14 tCO2e |
| département 01, jeu de test, cible 50 % électricité, 10 % gaz, 0 % fioul, 10 % bois, 30 % réseau | 509,17 tCO2e |
| région 84, jeu de test, même cible | 4 321,81 tCO2e |
| département 35, données réelles, même cible | 229 685,22 tCO2e |
| département 35, aucune part précisée (mix actuel) | 0 tCO2e |
| département 35, fioul à 0 | 55 998,69 tCO2e |
| département 35, fioul à 0 et bois à 10 % | 97 556,8 tCO2e |
| somme des 13 régions | 18 223 490,31 tCO2e |
| somme des 96 départements | 18 505 766,93 tCO2e |
| somme des 1 232 EPCI | 19 829 274,16 tCO2e |

Les valeurs sont recalculées hors du dépôt (Python, `Decimal`) à partir des CSV et des constantes.

## Limites

| Limite | Effet |
|---|---|
| Part nationale du chauffage | un département qui chauffe moins ou plus que la moyenne nationale est mal estimé ; Ille-et-Vilaine : 2,93 TWh de chauffage et d'ECS (électricité, gaz, fioul) sur 4,41 TWh tous usages |
| Bois | absent des données du territoire : un passage au bois supprime des émissions sans en retirer d'énergie du bois existant |
| GPL | 53,2 % de sa consommation sert au chauffage et à l'ECS ; il n'est pas modifiable |
| Territoire sans réseau de chaleur | facteur nul : un EPCI sans réseau qui vise du réseau de chaleur évite des émissions sans coût ; la somme des EPCI dépasse de 6,8 % celle des départements |
| Pompes à chaleur | la part de chauffage de l'électricité inclut les PAC, la cible est lue à 95 % : le gain d'une PAC (COP) n'est pas compté |
| Résultat négatif | une cible plus émettrice que l'actuel donne une réduction négative, sans plancher (gaz vers fioul : −62,14 tCO2e pour 1 000 MWh) |
| Effets rebond | non pris en compte (documentation, 7.2.3.6) |
| Appareils plus performants à vecteur égal | non comptés : un seul rendement par vecteur (équation 8) ; remplacer une chaudière gaz ancienne par une chaudière gaz récente n'évite rien ici |
| Outre-mer | 23 EPCI refusés (`missing_data`) faute de parc de logements |
| Logements d'avant 1948 | non distingués de ceux de 1948 à 1971, alors que leur performance peut s'en écarter nettement (documentation, 7.2.1.4 et 7.8.3) |
| Zone climatique | non prise en compte (documentation, 7.8.3) |
