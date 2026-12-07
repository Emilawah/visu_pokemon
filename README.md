# PokéStats Explorer

Site de visualisation de données sur l'univers Pokémon, réalisé avec **D3.js** (et **Leaflet** pour la carte).

## Lancer le site

Les pages chargent des fichiers CSV avec `d3.csv` et utilisent des modules JavaScript : il faut donc
passer par un petit serveur local (ouvrir `index.html` directement en `file://` ne fonctionne pas).

```bash
python3 -m http.server 8000
```

Puis ouvrir <http://localhost:8000>.

## Les pages

| Page | Fichier | Visualisation |
| --- | --- | --- |
| Accueil | `index.html` | Présentation, liens vers les visualisations |
| Types | `html/graph_type.html` | Graphique en araignée du nombre de Pokémon par type et par génération |
| Proportions | `html/proportions_types.html` | Barres empilées (type unique / double type) et matrice des combinaisons |
| Duel | `html/graph_duel.html` | Graphique « papillon » des dégâts subis / infligés par un type ou un double type |
| Statistiques | `html/statistiques_base.html` | Évolution des statistiques par génération (moyenne, médiane, quartiles) et tableau coloré |
| Légendaires | `html/legendaires.html` | Diagramme en barres des légendaires par génération, avec la liste des noms |
| Joueurs | `html/joueurs.html` | Carte des joueurs de tournois du JCC Pokémon, par mois ou par année |

Chaque page se termine par un encadré « Variables visuelles utilisées ».

## Organisation du code

```
css/commun.css     charte graphique (variables de couleurs, polices) + composants partagés
css/<page>.css     styles propres à chaque page
js/commun.js       module partagé : types et couleurs, chargement des CSV, infobulle,
                   accessibilité clavier, formats de nombres
js/<page>.js       un module par visualisation
csv/               données
assets/            icônes des types (PNG), image de la forêt, Pikachu animé
```

## Charte graphique

Inspirée du Pikachu qui court dans l'herbe : un fond ciel → prairie, des panneaux en verre dépoli
(`backdrop-filter`, façon interface Apple) et quatre couleurs pastel tirées de la scène :
jaune Pikachu (`--pika`, couleur principale), vert herbe (`--herbe`), bleu ciel (`--ciel`) et le rose
des joues (`--joue`) réservé aux accents. Police système (SF Pro sur Apple, Inter ailleurs).
Toutes les couleurs sont des variables CSS définies en haut de `css/commun.css`.

Les couleurs des 18 types restent les couleurs officielles (elles codent une donnée).

## Données

- `csv/pokemon.csv` : 1 104 lignes (1 025 espèces + formes alternatives : Méga, Primo, formes de Motisma…).
  Les visualisations ne gardent qu'une ligne par numéro de Pokédex (la forme de base, toujours en premier).
- `csv/tableau_types_pokemon.csv` : table des efficacités (attaquant × défenseur), génération 6 et suivantes.
- `csv/joueurs_par_mois_pays.csv` et `csv/tournois_pokemon_tcg.csv` : participants aux grands tournois
  officiels du JCC, source Limitless TCG (2019–2026).
