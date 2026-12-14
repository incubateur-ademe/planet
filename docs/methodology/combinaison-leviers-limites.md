# Combinaison des leviers et projection : ce qui nous limite

## État au 2026-12-01

Cette note date du 2026-11-30, avant l'implémentation des projections. Elle est gardée telle quelle sous cet état, qui dit ce qui a été fait depuis.

### Fait

| Point | État |
|---|---|
| Combinaison des leviers à date | Six scénarios : déchets, marchandises, personnes et résidentiel chaînés ; agriculture et UTCATF sommés (`scenario-*.md`) |
| Population | Évolution saisie dans les six scénarios ; la projection Insee par défaut n'est pas dans le paquet |
| Horizon | `anneeHorizon` obligatoire dans tout bloc `projection` ; la durée de l'occupation des sols en découle |
| Marchandises | Consommation des poids lourds et biocarburants de la SNBC3 embarqués ; électricité saisie à l'année d'horizon |
| Personnes | Emplois avec répartition des flux, consommation, biocarburants et électricité saisis |
| Résidentiel | Mix électrique et gazier, réseaux de chaleur, effet rebond et émissions hors périmètre saisis |
| Agriculture | Mix électrique et réseaux de chaleur saisis, mix gazier SNBC3 par défaut, sélection génétique SNBC3, comme la feuille `SG Agriculture` |
| UTCATF | Six tendances saisies, puits forestier de la SNBC3, arrachage des haies linéarisé sur 20 ans (tranché par le tableur, partie 11) |
| Hors périmètre | `emissionsHorsPerimetre` saisi, projeté avec la population (personnes, marchandises, résidentiel) ; pour les personnes (voitures, deux-roues, bus et cars) et les marchandises (véhicules utilitaires légers, poids lourds, non routier), par type de véhicule comme le tableur, saisi ou réparti avec la clé nationale de la SNBC3 |
| Messages d'erreur | En français, avec exemples ; détails des jeux de données en français |

### Ouvert

| Point | Détail |
|---|---|
| Valeurs par défaut SNBC | Embarquées depuis le 2026-12-01 pour le mix gazier (agriculture, résidentiel), la sélection génétique (agriculture) et la consommation et les biocarburants des personnes ; la saisie les remplace. Reste le mix électrique, saisi seul |
| Surcharge | Les séries embarquées (poids lourds, biocarburants, puits forestier) ne peuvent pas être remplacées par une saisie |
| Bâtiments neufs | Consommations RE2020 par typologie et par vecteur du résidentiel, non modélisées |
| Effet rebond | Appliqué à toute la consommation restante, le tableur le rattache aux logements rénovés |
| Formes sans « 1 − » | Correction 4 de `formula-corrections.md` à vérifier sur les ajouts |
| Mix électrique par filière | La production future n'est pas dans le fichier ; saisie seule |
| Facteur à 20 ans des haies | Valeur non écrite dans le tableur ; 100 % retenu |
| Résidents sur place | `1 + population + emploi`, comme la forme du tableur ; à emploi égal à la population (défaut de la doc), croissance comptée deux fois |
| Licence du fichier Run3 | Non indiquée ; voir `data/LICENSES.md` |
| Plusieurs horizons | Un horizon par requête ; une trajectoire annuelle demanderait `horizons: [...]` |
| Enveloppe de la requête | `id`, `territory`, `level`, `code`, `parameters` restent en anglais |

La licence des données est suivie dans `data/LICENSES.md`, pas ici.


Note d'information du 2026-11-30. Sources : documentation fonctionnelle PlanET (juin 2026, partie 8), tableur technique PlanET (onglet « Scénario global transport »), fichier `SNBC3_Hypotheses_AMS_Run3.xlsx` du ministère. Secteurs étudiés : transport de personnes (parties 1 à 4), transport de marchandises (5), résidentiel (6), agriculture (7), UTCATF (8), déchets (9) ; synthèse en partie 10. La méthode est suivie telle qu'écrite ; ses limites propres ne sont pas à corriger.

## 1. Ce que la méthode fixe

| Point | Ce que dit la méthode | Source |
|---|---|---|
| Deux phases | L'activation des leviers (à date), puis la projection dans le temps | doc, figures 8-1 et 8-4 |
| Ordre, transport (personnes et marchandises) | Sobriété, report modal, efficacité énergétique, électrification | doc, figures 8-1, 8-4, 8-5 |
| Ordre, résidentiel | Rénovation, changement de système de chauffage, sobriété | doc, figure 8-3 |
| Ordre, déchets | Changement de mode de traitement, sobriété | doc, figure 8-6 |
| Mode de calcul | Chaque levier met à jour des km.passagers et des facteurs d'émission ; les émissions sont la somme km × FE | tableur |
| Base du report des transports en commun vers les modes actifs | Les km des transports en commun (tableur), contre les km des voitures (équation 11 de la doc) | tableur, doc |
| Projection du transport de personnes | Population et emplois (territorial), consommation par km, mix électrique, biocarburants (national) | tableur |

## 2. Ce qui nous limite

| Limite | Détail | Conséquence |
|---|---|---|
| Formules de chaînage et de projection | Elles sont dessinées sous forme de formes groupées dans les onglets « Scénario global » du tableur ; la partie 11 les reprend. | Lisibles ; les écarts avec la doc sont listés en partie 11 |
| Inventaire à date | Le package n'en a pas : la collectivité le saisit, ou le lit dans l'inventaire territorialisé du CITEPA de 2021 ou, pour un EPCI, dans le bouquet des observatoires régionaux, CITEPA en secours (`inventaireADate`, personnes, marchandises, résidentiel et déchets, depuis le 2026-12-14). Le hors périmètre est l'inventaire moins la partie couverte par les leviers. | Sans saisie, pas de première colonne ; agriculture et UTCATF pas encore couverts |
| Hypothèses nationales | Source publique trouvée : consommation moyenne du parc roulant par motorisation (VP, VUL, PL, bus), taux d'incorporation de biocarburants en essence et en diesel, parts de motorisation. Pas annuelles : 2023, 2030, 2035, 2040, 2045, 2050. | Linéarisation entre les dates, horizon borné à 2050 |
| Facteur d'émission de l'électricité | Aucune série du CITEPA n'est publique. Le fichier donne les émissions de production d'électricité (de 2024 à 2050) et la production par filière. | Un facteur implicite est possible, à signaler comme approximation ; seul le rapport futur sur actuel compte |
| Population | Projections Insee par département, rapportées à l'EPCI au prorata de la population. Le domicile-travail se scinde en trois profils (résidents travaillant sur place, résidents travaillant à l'extérieur, frontaliers). | La présence de ce découpage dans nos données n'est pas vérifiée |
| Licences | Le fichier du ministère et le dépôt `snbc3` n'affichent pas de licence. La licence des projections Insee n'est pas vérifiée. | À ajouter à `docs/donnees-et-licences.md` comme « Inconnu » |
| Architecture | Un levier n'en importe pas un autre, et son `index.ts` n'expose que `estimate`. La combinaison suppose que chaque levier expose un calcul sur un état donné. | Choix de conception à arbitrer |
| Parquet SNBC3 | Il ne contient que des émissions et des consommations par sous-secteur, sans les hypothèses de la projection. | Inutilisable pour la phase 2 |

## 3. Ce qui ne nous limite pas

- La phase 1, la combinaison des leviers à date, n'a besoin d'aucune nouvelle donnée.
- Les limites que la méthode reconnaît elle-même (hors périmètre constant pour les déchets, pas d'interaction entre secteurs) ne sont pas à corriger.

## 4. À arbitrer

- Base du report des transports en commun vers les modes actifs : transports en commun (tableur) ou voitures (doc).
- Facteur d'émission de l'électricité : série à obtenir de l'ADEME ou du CITEPA, ou facteur implicite calculé depuis le fichier du ministère.
- Inventaire à date : saisi par la collectivité, ou lu dans l'inventaire territorialisé du CITEPA (toutes échelles, avec la part des personnes dans le transport), depuis le 2026-12-14 ; lu aussi dans le bouquet des observatoires régionaux pour un EPCI, CITEPA en secours ; restent à ajouter l'agriculture et l'UTCATF.
- Exposition du calcul sur état par chaque levier, au regard de la règle « un levier n'en importe pas un autre ».

## 5. Transport de marchandises

### Combinaison

Sources : documentation fonctionnelle (7.3.6 à 7.3.10, équations 16 à 21, figure 8-5) et tableur technique. L'état suivi est celui des tonnes.km (poids lourds, fluvial, ferroviaire) et des facteurs d'émission.

| Étape | Mise à jour de l'état | Source |
|---|---|---|
| 1. Sobriété logistique | `t.km PL = t.km PL × (1 − % de réduction du transport routier)` | équation 16 |
| 2. Report modal | Assiette : les t.km après sobriété, moins les t.km en cyclo-logistique. Le poids lourds perd `0,8064 × % ferroviaire + 0,8176 × % fluvial` ; le ferroviaire gagne `1,0164 × % ferroviaire` ; le fluvial gagne `0,9576 × % fluvial`. | équations 17 et 18 |
| 3. Efficacité | `FE PL × (1 − baisse)`, avec `baisse = 1 − 1 ÷ (1 + augmentation du taux de chargement) × (1 − application de l'écoconduite × 15 %)` | équations 19 et 20 |
| 4. Électrification | `FE PL = FE thermique × part thermique + FE électrique × part électrique` | équation 21 |

Les coefficients du report modal viennent des distances (×1,21 ferroviaire, ×1,14 fluvial), d'une part routière de 16 % et d'une part de l'autre mode de 84 %. L'illustration de la doc (p. 65) : 1 000 t.km reportés au ferroviaire donnent 193,6 t.km routiers et 1 016,4 t.km ferroviaires. Les émissions sont la somme `t.km × FE` sur les trois modes ; les FE du fluvial et du ferroviaire ne changent pas.

### Projection

D'après le tableur et le 8.2.3 : la population s'applique aux t.km des trois modes, puis viennent la baisse de consommation des poids lourds, le mix électrique et les biocarburants. Le hors périmètre (surtout le non routier) ne suit que la population.

### Ce qui nous limite en plus

| Limite | Détail | Conséquence |
|---|---|---|
| Facteurs d'émission croisés | Les équations 17 et 18 associent le facteur du fluvial à la ligne du report ferroviaire, et inversement. L'illustration de la page 65 donne raison à l'association par mode. | Ne concerne que le levier seul : la combinaison suit des t.km et des FE par mode, sans croisement. Le dépôt applique déjà le facteur de chaque mode (`points-a-arbitrer.md`) ; à confirmer par écrit |
| Cyclo-logistique | L'équation 17 retranche ses t.km de l'assiette du report sans leur attribuer de gain : la réduction baisse quand ils augmentent. Le tableau de combinaison du tableur ne les liste pas. | Levier seul : à suivre tel quel, comme le fait le dépôt. Combinaison : traitement à vérifier dans le tableur |
| Efficacité puis électrification | Le tableur parle de « FE PL après efficacité et électrification ». La doc ne dit pas si la baisse d'efficacité s'applique aussi à la part électrique du parc. | Même point que pour les personnes ; à vérifier dans le tableur |
| Maille régionale | Les données ne sont disponibles que par région (SDES, moitié des t.km chargées et moitié des t.km déchargées dans la région). | La projection de population serait régionale ; l'échelle de la projection Insee n'est pas vérifiée pour ce secteur |
| Périmètre | Les VUL, le transit et les trajets effectifs ne sont pas pris en compte (limites de la doc). | Aucune correction à apporter |
| Hypothèses nationales | Disponibles dans le fichier du ministère : consommation du parc roulant de poids lourds (diesel 32,1 L/100 km en 2023, 27,1 en 2030, 23,5 en 2050 ; électrique 100, 98 et 91 kWh/100 km) et part d'électriques dans le parc (0,2 % en 2023, 10 % en 2030, 78 % en 2050). | Mêmes réserves que pour les personnes : pas annuelles, linéarisation |
| Facteur d'émission de l'électricité | Même série manquante que pour les personnes. | Même arbitrage |

## 6. Résidentiel

### Combinaison

Sources : documentation fonctionnelle (7.2.2 à 7.2.4, équations 7 à 9, figure 8-3) et tableur technique (onglet « SG Résidentiel »). L'état suivi est la consommation par vecteur énergétique (électricité, gaz, GPL, fioul, bois, réseau de chaleur) ; les facteurs d'émission restent ceux de l'état initial.

| Étape | Mise à jour de l'état | Source |
|---|---|---|
| 1. Rénovation | Pour chaque vecteur : `consommation − Σ typologies [surface × % rénové × (consommation surfacique avant − après)]` | équation 7 |
| 2. Changement de système de chauffage | Pour chaque vecteur : `consommation + (part cible − ancienne part) × consommation totale d'énergie utile du parc ÷ rendement moyen du vecteur` | équation 8 |
| 3. Sobriété | Pour chaque vecteur : `consommation × (1 − % de réduction)`, appliquée à tout le parc | équation 9 |

Les émissions sont la somme `consommation × FE` sur les six vecteurs. Le FE de l'électricité est multiplié par 67,4 % (part de combustion à la centrale, doc 7.2.4.4).

### Projection

D'après le tableur : évolution de la surface habitée (population croisée avec la densification de l'habitat), mix électrique, mix gazier, décarbonation des réseaux de chaleur, effet rebond. Le hors périmètre (gaz fluorés, produits et engins domestiques) ne suit que la population.

### Ce qui nous limite en plus

| Limite | Détail | Conséquence |
|---|---|---|
| Énergie utile du parc | L'équation 8 utilise la « consommation totale d'énergie utile du parc ». Les libellés ne disent pas si elle est prise avant ou après la rénovation. | À vérifier dans le tableur |
| Paramètre de sobriété | L'équation 9 a deux paramètres (part des foyers, % de baisse) ; le tableur n'affiche qu'un « % de réduction de la consommation ». | Je suppose leur produit ; à vérifier |
| Libellés du tableur | Les colonnes de la combinaison portent des libellés décalés (« après sobriété » sous la rénovation). | L'ordre retenu est celui de la figure 8-3 |
| Dépendance entre leviers | La projection reprend la baisse du facteur d'émission du réseau de chaleur, qui dépend du levier de décarbonation des réseaux de chaleur du secteur énergie (note du tableur). | La combinaison dépend du résultat d'un levier d'un autre secteur |
| Surface habitée | Deux formules, selon que la population augmente ou diminue. La densification et les m² par nouvel habitant sont entièrement à la main de la collectivité, sans valeur par défaut calculée. | Valeurs par défaut égales entre elles, comme le tableur |
| Mix gazier | Source publique : taux d'incorporation de biométhane (3 % en 2023, 11 % en 2030, 35 % en 2040, 95 % en 2050) dans le fichier du ministère. | Utilisable pour le facteur d'émission du gaz |
| Mix électrique | Même série manquante que pour les transports. | Même arbitrage |
| Données | Les consommations viennent de l'approximation SDES, pas des données départementales du CEREN, et la rénovation suppose une rénovation globale (limites de la doc, 7.2.1.4). | Limites déjà portées par `docs/methodology/` |

## 7. Agriculture

### Combinaison

Le tableur dit que la méthode ne considère aucune interdépendance entre les leviers : la combinaison est une somme. Ordre de la figure 8-2 : pratiques de fertilisation azotée, élevage durable, bâtiments et machines agricoles.

### Projection

D'après le tableur et le 8.2.1 : mix électrique, mix gazier, décarbonation des réseaux de chaleur, sélection génétique (baisse du facteur d'émission du méthane de la fermentation entérique, de 0 à 5 %, valable à 50 ans, hypothèse SNBC). Les émissions hors périmètre (rizières, chaulage, brûlage de résidus) ne sont affectées par rien. Les régimes alimentaires, le développement du bio et les besoins en quantité ne sont pas modélisés (doc 8.2.1).

### Ce qui nous limite

| Limite | Détail | Conséquence |
|---|---|---|
| Sélection génétique | Le fichier du ministère donne 0 en 2023 et 2030, puis −5 % en 2050. | Valeur disponible ; linéarisation entre 2030 et 2050 |
| Part de biogaz injecté | Le facteur du gaz de la Base Empreinte inclut déjà la part actuelle ; la part future vient de la DGEC (biométhane : 3 % en 2023, 11 % en 2030, 95 % en 2050 dans le fichier). | Utilisable pour la projection du gaz |
| Production électrique future | Le tableur note « à voir en fonction de la discussion avec le CITEPA ». | Même arbitrage que pour le facteur d'émission de l'électricité |
| Dépendance entre leviers | Comme pour le résidentiel, la projection reprend le levier de décarbonation des réseaux de chaleur du secteur énergie. | À traiter au niveau de la combinaison |

## 8. UTCATF

### Combinaison

Le tableur dit que les leviers n'ont aucune interdépendance : la combinaison est une simple somme. Ordre de la figure 8-7 : haies (plantage), produits bois, pratiques stockantes, changement d'occupation des sols.

### Projection

Six tendances que la collectivité renseigne (arrachage de haies en km/an, artificialisation et sa limitation en ha/an, destruction de zones humides, mise en culture des prairies et sa limitation en ha/an), plus la chute du puits forestier, nationale (doc 8.2.7).

### Ce qui nous limite

| Limite | Détail | Conséquence |
|---|---|---|
| Arrachage de haies | La doc dit que l'arrachage peut être modélisé par une cinétique rapide, avec un déstockage total l'année de l'arrachage, puis que le facteur (100 tC/km × 44/12) est à linéariser sur 20 ans. | Ambiguïté dans la doc elle-même ; à confirmer par écrit |
| Chute du puits forestier | La doc donne les valeurs de la SNBC pour 2030 et 2050 et linéarise entre les deux ; elle exclut les nouvelles forêts et les prélèvements pour ne pas les compter deux fois. Le fichier du ministère a des pas intermédiaires (flux des forêts hors sols : −64,5 Mt CO2e en 2024, −35,1 en 2030, −16,6 en 2050) et donne séparément mortalité, accroissement, prélèvements et boisement. | Série disponible ; décider si on suit la linéarisation de la doc ou les pas intermédiaires du fichier |
| Rythme d'artificialisation | Source du tableur : « Mon Diagnostic Artificialisation » (commune à région). | Pas dans nos données aujourd'hui |
| Paramètres territoriaux | Arrachage, destruction de zones humides, mise en culture et préservation des prairies : aucun proxy, entièrement à la main de la collectivité. | Paramètres d'entrée sans valeur par défaut ; le « rythme de préservation des prairies permanentes » est déjà noté dans `points-a-arbitrer.md` |
| Horizon | Les bilans sont sur 20 ans (part du stock atteinte au bout de 20 ans), linéarisés (doc 8.1.6). | L'horizon est un paramètre, sans interpolation SNBC pour ces leviers |

## 9. Déchets

### Combinaison

Ordre de la figure 8-6 : changement de mode de traitement, puis sobriété. L'état suivi est le tonnage de déchets ménagers, les parts stockées et incinérées, et les facteurs d'émission.

### Projection

Population des territoires qui dépendent des sites de traitement : par défaut, l'évolution de la population du département (Insee, scénario central), modifiable par la collectivité (doc 8.2.6). Le hors périmètre (déchets hors ménagers, eaux usées) est constant.

### Ce qui nous limite

| Limite | Détail | Conséquence |
|---|---|---|
| Captation du méthane | L'en-tête du tableur cite une « évolution de la captation de méthane » ; aucun paramètre n'est défini dessous, et la figure 8-6 de la doc ne la montre pas. | Hors périmètre de la méthode telle qu'écrite |
| Population couverte | Il faut le rattachement des collectivités aux sites de traitement dont elles dépendent. | Valeur à fournir par la collectivité ou par défaut le département |
| Données nationales | Aucune hypothèse SNBC n'est nécessaire pour ce secteur. | Aucune dépendance au fichier du ministère |

## 10. Synthèse

| Secteur | Combinaison | Chaînage à vérifier dans le tableur | Dépend de séries nationales |
|---|---|---|---|
| Transport de personnes | Par état (km, FE) | Formules reconstituées des libellés | Oui : consommation par km, biocarburants, FE électricité |
| Transport de marchandises | Par état (t.km, FE) | Cyclo-logistique, efficacité puis électrification | Oui : mêmes séries |
| Résidentiel | Par état (consommation par vecteur) | Énergie utile du parc, paramètre de sobriété | Oui : FE électricité, biométhane ; dépend du levier réseaux de chaleur |
| Agriculture | Somme | Aucun | Oui : FE électricité, biométhane, sélection génétique |
| UTCATF | Somme | Aucun | Oui : puits forestier |
| Déchets | Par état (tonnes, parts, FE) | Aucun identifié | Non |
| Énergie | Un seul levier (réseaux de chaleur), pas de combinaison | Aucun | Voir la dépendance du résidentiel et de l'agriculture |

Points communs : le facteur d'émission de l'électricité (série manquante), la licence du fichier du ministère, et l'exposition par chaque levier d'un calcul sur un état donné.

## 11. Formules lues dans les onglets « Scénario global »

Les formules de combinaison et de projection sont dans les onglets « Scénario global transport », « SG Résidentiel », « SG Agriculture », « SG UTCATF » et « Scénario global Déchets » du tableur technique, sous forme de formes dessinées. Elles ont été reconstituées à partir de la position des formes. Les parties 5 à 9 sont à relire à la lumière de ce qui suit.

### Ce qui est maintenant tranché

| Question | Réponse du tableur |
|---|---|
| Base du report des transports en commun vers les modes actifs | Les km des transports en commun : `TC' = TC × (1 − % TC→actifs) + VP × % VP→TC` |
| Cyclo-logistique dans la combinaison des marchandises | Absente de la combinaison : `t.km PL après report = t.km PL après sobriété × (% ferroviaire × 0,8064 + % fluvial × 0,8176)` |
| Efficacité et électrification | L'électrification se calcule d'abord sur le facteur d'émission (parc électrifié), puis l'efficacité s'applique à ce facteur : `FE après efficacité et électrification = FE du parc électrifié × % de baisse` |
| Mix gazier | `FE gaz = FE gaz initial × (1 − (part de biogaz future − part actuelle))` |
| Mix électrique | `FE électrique futur = 0,674 × Σ (production par filière × FE de la filière) ÷ Σ production` |
| Réseaux de chaleur | `FE réseau = FE initial × % de réduction du FE moyen` (levier de décarbonation des réseaux de chaleur) |
| Biocarburants | `FE thermique × (1 − (part cible de biocarburant − part actuelle))`, pour l'essence et le diesel |
| Consommation des véhicules | `FE × consommation future ÷ actuelle`, par motorisation |
| Population | `nouveaux habitants = pop EPCI × (pop département future ÷ actuelle − 1)` ; `% d'évolution = nouveaux habitants ÷ pop EPCI + 1` ; emplois par la même règle |
| Déchets | `tonnes après population = tonnes des leviers × pop département future ÷ actuelle` ; sobriété et changement de traitement comme en partie 9 |
| Sélection génétique | `FE méthane de la fermentation = FE initial × % de baisse` |
| Arrachage de haies | `km/an × FE de stockage (tC/km) × 44/12 × 1/20` : linéarisé sur 20 ans, ce qui tranche l'ambiguïté de la doc |
| Autres tendances UTCATF | `ha/an × FE de conversion (tC/ha/an) × 44/12 × (année cible − année de référence)` |
| Puits forestier | `(chute nationale − nouvelles forêts) × surface de forêt du territoire ÷ nationale × (année cible − année de référence)` |
| Résidentiel, surface habitée | Si la population augmente : `pop initiale × m² par habitant futur + nouveaux habitants × m² par nouvel habitant futur` ; sinon : `surface × % de diminution`. Les consommations des logements neufs s'ajoutent par typologie et par vecteur. |
| Résidentiel, sobriété et effet rebond | `consommation après rénovation et changement de système × % de réduction` ; `effet rebond = consommation des leviers × % d'augmentation` |

### Ce qui reste ouvert

| Point | Détail |
|---|---|
| Formes sans « 1 − » | Plusieurs formules écrivent `valeur × % de réduction` (sobriété des déchets, report modal, efficacité, sobriété résidentielle, sélection génétique). C'est la correction 4 de `docs/methodology/formula-corrections.md` ; à appliquer de la même façon. |
| Énergie utile du parc | La formule du changement de système ne dit pas si elle est prise avant ou après la rénovation. |
| Production d'électricité par filière | Le fichier du ministère ne donne que « PPE 3 » dans ses cellules de production par filière : les TWh futurs ne sont pas disponibles, ni les facteurs d'émission par filière. Seules les émissions de production sont données. |
| Prélèvements du puits forestier | Le tableur les cite en commentaire et la forme dessinée ne les montre pas. |
| Hors périmètre | Il se déduit de l'inventaire à date saisi (`inventaireADate`), ou la collectivité le saisit directement (`emissionsHorsPerimetre`). |

### Écarts assumés du paquet à ces formes

| Forme | Ce que fait le paquet | Raison |
|---|---|---|
| Zones humides | part culture à 0, surface de culture au dénominateur | ALDO n'a pas de facteur zones humides vers cultures |
| Surface habitée en hausse | toute la consommation mise à l'échelle, sans logements neufs | décision de l'équipe d'ignorer les logements neufs (RE2020) |
| Gaz des voitures et des poids lourds | biocarburants et baisse de consommation du diesel appliqués à toute la part thermique, gaz compris ; les bus au gaz suivent leur propre consommation, sans biocarburants, depuis le 2026-12-02 | voitures : pas de série SNBC3 de consommation au gaz dans le paquet ; poids lourds : pas de facteur OMINEA au gaz dans le paquet |
| Biocarburants des voitures | moyenne simple des hausses d'incorporation de l'essence et du diesel (2030 : 3,5 et 4,4 points, soit 3,95) | le tableur (`Scénario global transport`, forme B157:K169) pondère par la part du parc et le facteur de chaque carburant ; le paquet ne distingue pas essence et diesel dans le parc thermique |
| Efficacité des transports collectifs | baisse appliquée au seul facteur du bus | le dessin du scénario global (`Scénario global transport`, formes G53:K55 et A61:F61) l'applique au facteur TC entier, ferré compris ; l'onglet du levier (`TrsptPers_Efficacité`) écrit « TC routiers », que le paquet suit ; le ferré pèse 0,35 % du total en région 84 et 8,3 % en Île-de-France |
