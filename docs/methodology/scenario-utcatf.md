# Scénario UTCATF : combinaison des leviers

Identifiant : `scenario_utcatf`. Niveaux : région, département et EPCI. Estimation à date, sans évolution structurelle.

## Principe

La feuille `SG UTCATF` du tableur dit : « Les leviers du secteur UTCATF n'ont aucune interdépendance, ainsi la combinaison des leviers est une simple somme. » Le scénario somme les réductions de `haies`, `occupation_des_sols`, `produits_bois` et `pratiques_stockantes`. Chaque étape de `steps` est la réduction du levier seul. Comme pour l'agriculture, aucun état n'est enchaîné et les émissions de départ ne sont pas renvoyées.

## Particularités

- `haies` et `pratiques_stockantes` ne dépendent pas du territoire : leurs paramètres sont des quantités absolues (kilomètres de haies, hectares). Le territoire du scénario ne sert qu'à `occupation_des_sols` et `produits_bois`.
- Les niveaux ne sont vérifiés que pour les leviers demandés.
- Les hypothèses appliquées des leviers sont réunies ; si deux leviers annoncent la même clé, la valeur du dernier l'emporte.

## Limites

- Pas d'évolution structurelle : le tableur prévoit à l'échelle du territoire l'arrachage des haies, l'artificialisation et sa limitation, la destruction des zones humides, la mise en culture et la préservation des prairies (rythmes en ha/an ou km/an saisis par la collectivité, multipliés par un facteur d'émission de conversion du stock de carbone et par l'écart d'années), et à l'échelle nationale la chute du puits forestier, dont il faut déduire la hausse des prélèvements du levier `produits_bois` et les nouvelles forêts du levier `occupation_des_sols` pour éviter un double compte.
- Le tableur linéarise le bilan sur 20 ans (part du stock atteint par le réservoir) ; le levier `occupation_des_sols` porte déjà son horizon.
- Paramètres des quatre leviers encore en anglais.
- Les limites de chaque levier demandé s'appliquent aussi.
