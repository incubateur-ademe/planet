# Sources de données et licences, par scénario

Ce document reprend, scénario par scénario, chaque donnée que le paquet utilise : les jeux de `data/` (extraits redistribués) et les valeurs reprises comme constantes dans le code (facteurs d'émission, hypothèses nationales). Le détail fichier par fichier, avec les liens et les dates de récupération, est dans `data/LICENSES.md`.

Le statut est celui de `data/LICENSES.md`, pour une redistribution dans un paquet public :

- **Ouverte** : licence ouverte lue ;
- **Conditions** : réutilisation autorisée sous conditions explicites (citer la source, ne pas modifier) ;
- **À clarifier** : aucune licence lisible, ou une licence ambiguë ;
- **Bloquant** : conflit apparent ou autorisation nécessaire.

Vérification : 2026-11-24 pour tous les producteurs, puis 2026-12-16 pour ceux qui restaient à clarifier ou bloquants, sur les pages officielles des producteurs, sans avis juridique.

## Commun à plusieurs scénarios

| Donnée | Producteur et jeu | Où dans le paquet | Scénarios | Statut |
|---|---|---|---|---|
| Rattachement des communes aux EPCI, départements et régions | geo.api.gouv.fr (découpage administratif) | `data/territoires` | tous | Ouverte (Licence Ouverte 2.0 du jeu « Découpage administratif » de data.gouv.fr, qui alimente l'API ; les mentions de l'API renvoient une erreur 404) |
| Inventaire à date, source « citepa » | CITEPA, inventaire territorialisé (IGT, édition 2023, année 2021), publié par Ecolab sur data.gouv.fr | `data/citepa-inventaire` | personnes, marchandises, résidentiel, déchets, agriculture | Ouverte |
| Inventaire à date, source « observatoires » | RARE, bouquet d'indicateurs communs Énergie-Climat des OREC (v2.5), EPCI seulement | `data/orec-bouquet` | personnes, marchandises, résidentiel, déchets | À clarifier (`notspecified` sur data.gouv.fr ; le site du RARE interdit la reproduction sans accord préalable) |
| Facteur d'émission de l'électricité | ADEME, Base Empreinte, élément 43642 « Electricité 2024 - mix moyen » | constante, `src/domain/emission-factors.ts` | personnes, marchandises, résidentiel, agriculture | À clarifier (conditions générales propres, téléchargeables avec un compte, non lues) |
| Facteurs d'émission du gaz naturel, du fioul domestique et du GPL | CITEPA, OMINEA, base `BDD_OMINEA_A_EF`, 2024 | constantes, `src/domain/emission-factors.ts` | résidentiel, agriculture | Conditions (citer le CITEPA à chaque utilisation) |
| Formules, paramètres par défaut et plusieurs facteurs | ADEME, tableur PlanET V1 | constantes citées par cellule | tous | À clarifier (tableur introuvable en ligne) |
| Méthode | ADEME, CGDD, DGEC, SGPE, documentation de la méthode PlanET (juin 2026) | constantes citées par page | tous | non publiée à notre connaissance : licence à demander |
| Hypothèses nationales de la SNBC3 | Ministère de la Transition écologique, `SNBC3_Hypotheses_AMS_Run3.xlsx` (scénario AMS, run 3, Hexagone) | `data/snbc3-*` | tous, pour la projection à l'horizon | Ouverte (Licence Ouverte Etalab 2.0 des contenus de ecologie.gouv.fr, sauf droits de tiers) |

Le scénario UTCATF n'utilise aucune source d'inventaire : l'inventaire à date s'y saisit seulement, aucune source publique ne couvre ce secteur (l'IGT ne le renseigne pas, le bouquet des OREC n'a pas d'indicateur UTCATF).

## Transport de personnes (`scenario_personnes`)

Leviers : sobriété des déplacements, report modal, efficacité, électrification.

| Donnée | Producteur et jeu | Où dans le paquet | Statut |
|---|---|---|---|
| Déplacements domicile-travail par mode et émissions | Insee et SDES, estimation des émissions des déplacements domicile-travail, millésime 2022 | `data/transport-personnes` | Ouverte (Licence Ouverte 2.0) |
| Parc de voitures et de bus par carburant | SDES, parc de véhicules routiers (RSVERO) au 1er janvier 2025 | `data/transport-personnes` | Ouverte (Licence Ouverte v1) |
| Facteurs des voitures, des bus et du ferroviaire | ADEME, Base Empreinte (éléments 28007, 43255, bus électrique) et Base Carbone (taux de remplissage, documentation générale v23.11.0) ; CITEPA, OMINEA | constantes | À clarifier (conditions générales propres, téléchargeables avec un compte, non lues) ; Conditions (citer le CITEPA à chaque utilisation) |
| Projection : consommation des voitures, biocarburants de l'essence et du diesel | SNBC3 run 3, feuille Transports | `data/snbc3-hypotheses-nationales`, `data/snbc3-poids-lourds` | Ouverte (Licence Ouverte Etalab 2.0 des contenus de ecologie.gouv.fr, sauf droits de tiers) |
| Part des personnes dans le transport (inventaire à date) | SNBC3 run 3, émissions 2023 lues dans l'outil ADEME de trajectoire GES de référence, version 2.3 (dépôt `incubateur-ademe/snbc3`) | `data/snbc3-emissions-transport` | À clarifier (aucune licence sur le dépôt de l'outil) |

## Transport de marchandises (`scenario_marchandises`)

Leviers : sobriété logistique, report modal, efficacité, électrification.

| Donnée | Producteur et jeu | Où dans le paquet | Statut |
|---|---|---|---|
| Tonnes.kilomètres par région et type de flux | SDES, « Le transport routier de marchandises sous pavillons européens en 2024 » | `data/transport-marchandises` | Ouverte (mentions légales du SDES, déduit) |
| Parc de poids lourds par région | SDES, parc de véhicules routiers (DiDo), 2024 | `data/transport-marchandises` | Ouverte (Licence Ouverte v1) |
| CO2 des poids lourds diesel par véhicule.kilomètre | CITEPA, OMINEA 2024 | `data/transport-marchandises` | Conditions (citer le CITEPA à chaque utilisation) |
| Facteurs du train, du fluvial et des poids lourds électriques | ADEME, Base Empreinte (éléments 47691, 28030) ; tableur PlanET V1, `FE_fluvial` (six facteurs de la Base Empreinte, flotte VNF 2016) | constantes | À clarifier (conditions générales propres, téléchargeables avec un compte, non lues) ; À clarifier (tableur introuvable en ligne) |
| Projection : parc, consommation et biocarburants des poids lourds | SNBC3 run 3, feuille Transports | `data/snbc3-poids-lourds` | Ouverte (Licence Ouverte Etalab 2.0 des contenus de ecologie.gouv.fr, sauf droits de tiers) |
| Part des marchandises dans le transport (inventaire à date) | outil ADEME de trajectoire GES de référence, version 2.3 | `data/snbc3-emissions-transport` | À clarifier (aucune licence sur le dépôt de l'outil) |

## Résidentiel (`scenario_residentiel`)

Leviers : rénovation, changement de système de chauffage, sobriété.

| Donnée | Producteur et jeu | Où dans le paquet | Statut |
|---|---|---|---|
| Consommation résidentielle par région | SDES, données régionales de production et de consommation finale de l'énergie, 2024 | `data/residentiel-sobriete` | Ouverte (mentions légales du SDES, déduit) |
| Consommation d'électricité, de gaz et de chaleur par département et EPCI ; ventes de fioul et de GPL par département | SDES, données locales de consommation d'énergie (IRIS, EPCI, commune), 2024 ; ventes de produits pétroliers | `data/residentiel-sobriete` | Ouverte (Licence Ouverte v1) |
| Part du fioul et du GPL dans les produits pétroliers | CEREN, consommation nationale 2024 (deux valeurs) | constante, `src/dataset-builders/residentiel-sobriete/ceren-national-fuel-consumption.ts` | À clarifier (« © Ceren », aucune clause de réutilisation) |
| Part du chauffage et de l'eau chaude par énergie | SDES, « Consommation énergétique du secteur résidentiel » 2024 (données du CEREN republiées) | constante, `src/domain/residential-heating-shares.ts` | Ouverte (SDES) |
| Surfaces des logements par type, combustible et période | Insee, recensement de la population 2022, fichier détail Logements | `data/residentiel-logements` | Ouverte (Licence Ouverte 2.0) |
| Contenu CO2 des réseaux de chaleur | France Chaleur Urbaine | `data/reseaux-chaleur` | **Bloquant** tel quel : l'extrait vient de l'API, couverte par les mentions du site (réutilisation non commerciale) ; le même contenu CO2 est publié sous Licence Ouverte 2.0 sur data.gouv.fr (« Tracés des réseaux de chaleur et de froid ») |
| Livraisons des réseaux de chaleur | SDES, données locales de consommation de chaleur et de froid, 2024 | `data/reseaux-chaleur` | Ouverte (Licence Ouverte v1) |
| Coefficient d'énergie primaire de l'électricité | arrêté du 13 août 2025 relatif au DPE | constante | texte réglementaire |
| Projection : biométhane du réseau de gaz | SNBC3 run 3, feuille Energie, ligne 100 | `data/snbc3-hypotheses-nationales` | Ouverte (Licence Ouverte Etalab 2.0 des contenus de ecologie.gouv.fr, sauf droits de tiers) |

## Déchets (`scenario_dechets`)

Leviers : changement de mode de traitement, sobriété.

| Donnée | Producteur et jeu | Où dans le paquet | Statut |
|---|---|---|---|
| Tonnages de déchets ménagers par mode de traitement | Géorisques, IREP 2022 (restitution du registre BDREP), déchets non dangereux du chapitre 20 | `data/dechets` | Ouverte (Licence Ouverte Etalab 2.0) |
| Facteurs de stockage et d'incinération par code de déchet | tableur PlanET V1, feuille `FE_déchets` (facteurs de la Base Empreinte de l'ADEME) | `data/dechets` | À clarifier (tableur introuvable en ligne) ; À clarifier (conditions générales propres, téléchargeables avec un compte, non lues) |

## Agriculture (`scenario_agriculture`)

Leviers : fertilisation azotée, élevage durable, bâtiments et machines agricoles.

| Donnée | Producteur et jeu | Où dans le paquet | Statut |
|---|---|---|---|
| Livraisons d'azote minéral par département | UNIFA, livraisons d'engrais, campagnes 2022-2023 et 2023-2024 | `data/fertilisation-azotee` | **Bloquant** (« tous les droits de reproduction […] sont réservés », mentions légales archivées en janvier 2026 ; site inaccessible) |
| Surfaces en agriculture biologique | Agence Bio, surfaces certifiées par EPCI et département, 2024 | `data/fertilisation-azotee` | Ouverte (Licence Ouverte 2.0) |
| Surface agricole utile | Agreste, recensement agricole 2010 et 2020 | `data/surface-agricole-utile` | Conditions (« Source : Agreste », sans modification ; les jeux Agreste de data.gouv.fr sont sous Licence Ouverte) |
| Facteur des engrais azotés | ADEME, Base Empreinte, élément 24270 | constante | À clarifier (conditions générales propres, téléchargeables avec un compte, non lues) |
| Cheptels par département et région | Agreste, recensement agricole 2020 | `data/elevage-durable` | Conditions (« Source : Agreste », sans modification ; les jeux Agreste de data.gouv.fr sont sous Licence Ouverte) |
| Vaches laitières par département et région | Cartostat, 2020 | `data/elevage-durable` | Ouverte (Licence Ouverte v1, fiche data.gouv.fr de Cartostat) |
| Facteurs de l'élevage (fermentation entérique, déjections) | ADEME, Base Carbone, documentation « Agriculture - cheptels » (OMINEA 2013 du CITEPA) ; CITEPA, OMINEA 2026 (méthanisation) ; valeurs par défaut du GIEC | `data/elevage-durable`, constantes | Ouverte pour la Base Carbone (Licence Ouverte 2.0) ; Conditions pour OMINEA (citer le CITEPA) |
| Consommations d'énergie de l'agriculture | SDES, données régionales et locales (IRIS, EPCI), 2024 | `data/batiments-machines-agricoles` | Ouverte |
| Gazole des engins agricoles | CITEPA, OMINEA, NAPFUE 205, SNAP 080601 | constante | Conditions (citer le CITEPA à chaque utilisation) |
| Contenu CO2 des réseaux de chaleur | France Chaleur Urbaine | `data/reseaux-chaleur` | **Bloquant** tel quel : l'extrait vient de l'API, couverte par les mentions du site (réutilisation non commerciale) ; le même contenu CO2 est publié sous Licence Ouverte 2.0 sur data.gouv.fr (« Tracés des réseaux de chaleur et de froid ») |
| Projection : biométhane, sélection génétique | SNBC3 run 3, feuilles Energie et Agriculture | `data/snbc3-hypotheses-nationales` | Ouverte (Licence Ouverte Etalab 2.0 des contenus de ecologie.gouv.fr, sauf droits de tiers) |

## UTCATF (`scenario_utcatf`)

Leviers : haies, changement d'occupation des sols, pratiques stockantes, produits bois.

| Donnée | Producteur et jeu | Où dans le paquet | Statut |
|---|---|---|---|
| Surfaces par type de sol et facteurs de stockage | ADEME, ALDO (stocks de carbone par commune, flux unitaires par commune et EPCI) | `data/occupation-des-sols` | Ouverte (Licence Ouverte 2.0) |
| Récolte de bois | Agreste, enquête EXFSRI, tableau EXFNR00, 2018 à 2022 | `data/produits-bois` | Conditions (« Source : Agreste », sans modification ; les jeux Agreste de data.gouv.fr sont sous Licence Ouverte) |
| Produits bois en tonnes de carbone | CITEPA, OMINEA 2026, UTCATF, tableau 45 | `data/produits-bois` | Conditions (citer le CITEPA à chaque utilisation) |
| Surfaces de forêt | ADEME, ALDO | `data/produits-bois` | Ouverte (Licence Ouverte 2.0) |
| Stock de carbone d'une haie (100 tC par km) | ADEME, « Stocks de bois et de carbone dans les haies bocagères françaises », p. 41, cité par la documentation (8.2.7) ; Label bas carbone, méthode Haies | constantes | À clarifier (conditions de la librairie ADEME : usage privé seulement ; leur application à la citation d'une valeur n'est pas établie) |
| Flux des pratiques stockantes | étude « A marginal abatement cost curve for climate change mitigation » citée par la documentation, p. 73 | constantes | valeurs citées depuis la documentation ; licence de l'étude non vérifiée |
| Projection : puits forestier, prélèvements | SNBC3 run 3, feuille UTCATF | `data/snbc3-foret` | Ouverte (Licence Ouverte Etalab 2.0 des contenus de ecologie.gouv.fr, sauf droits de tiers) |

## Ce qui bloque ou reste à demander

| Sujet | Statut | Action | À qui |
|---|---|---|---|
| Contenu CO2 des réseaux de chaleur (résidentiel, agriculture) | Bloquant | reconstruire `data/reseaux-chaleur` depuis le fichier data.gouv.fr de France Chaleur Urbaine, sous Licence Ouverte 2.0, au lieu de l'API (PR de données à part) | équipe |
| Livraisons d'azote de l'UNIFA (agriculture) | Bloquant | demander une autorisation écrite de redistribution, ou trouver une autre source publique | UNIFA |
| Base Empreinte (facteurs de tous les scénarios) | À clarifier | obtenir le texte des conditions générales et savoir si des extraits peuvent être redistribués dans un paquet public | ADEME |
| Tableur PlanET V1 (formules, facteurs des déchets et du fluvial) | À clarifier | savoir s'il sera publié, et sous quelle licence | ADEME |
| Documentation de la méthode PlanET (juin 2026) | À clarifier | savoir si elle est publiée, et sous quelle licence | ADEME, CGDD |
| Bouquet des OREC (inventaire à date) | À clarifier | faire renseigner la licence sur data.gouv.fr | RARE |
| CEREN (deux valeurs nationales, résidentiel) | À clarifier | demander les conditions de réutilisation | CEREN |
| Outil ADEME de trajectoire GES de référence (part des personnes dans le transport) | À clarifier | faire ajouter une licence au dépôt `incubateur-ademe/snbc3` | ADEME |
| Rapports de la librairie ADEME (stock de carbone des haies) | À clarifier | savoir si citer une valeur chiffrée avec sa source est autorisé | ADEME |
| Version de la SNBC3 | Ouverte | faire confirmer que le run 3 est la version du scénario de référence adoptée (décret n° 2026-636 du 16 juillet 2026, lu sur un site secondaire, pas encore sur Légifrance) | DGEC |
