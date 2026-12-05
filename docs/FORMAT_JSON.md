# Format de sauvegarde Lampyris (version 1)

Fichier produit par "Export" -> "Sauvegarde JSON" (`*.lampyris.json`) et lu par "Importer une sauvegarde...".
L'import *fusionne* le contenu avec le tableau ouvert (annulable avec Ctrl+Z) ; dans un tableau non vide, le contenu arrive au centre de la vue.

## Enveloppe

```json
{
"format": "lampyris",
"version": 1,
"title": "Mon projet",
"exportedAt": "2026-11-10T20:49:00.000Z",
"layers": [{ "id": "base", "name": "Calque 1", "lk": false }],
"elements": [
{ "id": "k3f9...", "type": "sticky", "x": 0, "y": 0, "w": 220, "h": 160, "color": "#ffd966", "text": "Bonjour" }
]
}
```

| Clé | Type | Rôle |
|---|---|---|
| `format` | `"lampyris"` | Obligatoire (sinon le fichier est refusé). L'ancien nom `"peerboard"` (le projet s'appelait ainsi avant mais malheureusement c'était déjà pris) est toujours accepté à l'import : les sauvegardes existantes restent lisibles. |
| `version` | entier | `1`. Un fichier de version supérieure est refusé avec un message. Les champs inconnus sont ignorés, les champs absents prennent leur valeur par défaut : un fichier plus ancien reste lisible (ou du moins on essaie !). |
| `title` | texte | Titre du projet (informatif : l'import ne renomme pas le projet). |
| `exportedAt` | date ISO | Informatif. |
| `layers` | liste | Calques : `id` (<= 20 car.), `name` (<= 30 car.), `lk` (verrouillé). Ordre = du bas vers le haut, 30 calques maximum. À l'import, les calques inconnus sont ajoutés, les existants sont conservés. |
| `elements` | liste | Un objet par élément, un par ligne dans le fichier (lisible et comparable avec `diff`). 5 000 éléments maximum importés. |

Un fichier peut aussi être un simple tableau JSON d'éléments (sans enveloppe), accepté tel quel.

Limite de taille à l'import : 60 Mo.

## Éléments

`type` parmi `rect`, `ellipse`, `poly`, `sticky` (note), `text`, `image`, `frame` (cadre), `table`, `card` (carte de données), `icon`, `line`, `arrow`, `pen` (crayon, surligneur, pinceau). Les éléments d'un autre type sont ignorés.

`id` identifie l'élément (utilisé par les liaisons `b1`/`b2`). À l'import, de nouveaux identifiants sont attribués et les liaisons sont recalculées.

Toute valeur est revalidée à la lecture (fichier, pair WebRTC ou collage) : un champ invalide est remplacé par sa valeur par défaut, jamais interprété comme du code.

### Champs communs

| Champ | Type / valeurs | Défaut | Remarque |
|---|---|---|---|
| `x`, `y` | nombre entre -10 000 000 et 10 000 000 | 0 | Coin haut-gauche (pour `line`/`arrow` : point de départ). |
| `w`, `h` | nombre entre 0 et 10 000 000 | 0 | Taille. |
| `x2`, `y2` | nombre entre -10 000 000 et 10 000 000 | 0 | Point d'arrivée de `line` / `arrow` uniquement. |
| `rot` | degrés | 0 | Rotation autour du centre, ramenée dans ]-180 ; 180]. Ignorée pour `line`, `arrow` et `frame`. |
| `z` | nombre | 0 | Ordre de superposition (au sein d'un calque). |
| `ly` | texte <= 20 | calque du bas | Identifiant de calque. |
| `g` | texte <= 20 | `""` | Identifiant de groupe (même valeur = même groupe). |
| `lk` | booléen | `false` | Verrouillé : ni déplacé, ni modifié, ni supprimé. |
| `hid` | booléen | `false` | Masqué. |
| `au` | texte <= 40 | `""` | Pseudo de l'auteur à la création. |
| `mb` | texte <= 40 | `""` | Dernier à avoir modifié. |
| `ct`, `mt` | ms depuis 1970 | 0 | Dates de création / de modification. |

### Apparence

| Champ | Valeurs | Défaut |
|---|---|---|
| `color` | `#rrggbb` | `#000000` |
| `sw` | 1 - 40 | 3 (épaisseur du trait) |
| `fm` | `opaque`, `transparent`, `none` | `transparent` (ancien `fill: false` -> `none`) |
| `fc` | `#rrggbb` ou absent | automatique |
| `r` | 0 - 200 | 8 (rayon des coins) |
| `op` | 0,05 - 1 | 1 (opacité) |
| `ds` | `solid`, `dashed`, `dotted` | `solid` |
| `lc` | `round`, `butt`, `square` | `round` (extrémités) |
| `sh` / `sd` | booléen / 1 - 3 | `false` / 2 (ombre et son intensité) |
| `lr` | booléen | `false` (proportions verrouillées) |
| `k` | pour `poly` : nom de la forme (voir `src/shapes.js`) | `triangle` |

### Texte

`text` (<= 4 000 car.) est porté par `rect`, `ellipse`, `poly`, `sticky`, `text`, `frame`, `line`, `arrow`, `table` et `card`.

| Champ | Valeurs | Défaut |
|---|---|---|
| `ff` | `sans`, `serif`, `mono`, `hand`, `title` | `sans` (piles de polices système) |
| `fs` | 6 - 300 | 24 (`text`), 18 (`sticky`, formes), 16 (cadres, tableaux, cartes, traits) |
| `b`, `i`, `u`, `s` | booléens | `false` (gras, italique, souligné, barré) |
| `ta` | `left`, `center`, `right` | selon le type |
| `va` | `top`, `middle`, `bottom` | selon le type |
| `lh` | 0,8 - 3 | 1,3 (interligne) |
| `tc` | `#rrggbb` | automatique (un `text` utilise `color`) |
| `th` | `#rrggbb` | aucun (surlignage) |
| `to` / `toc` | 0 - 12 / `#rrggbb` | 0 / automatique (contour des lettres) |
| `hm` | booléen | `false` (texte libre : hauteur fixée à la main) |
| `rt` | liste de morceaux | `[]` |

`rt` = mise en forme partielle : `[{ "s": 0, "e": 5, "b": true, "i": false, "u": true, "k": true, "c": "#d93025", "h": "#fff2a8" }]`. `s` début, `e` fin exclue (indices dans `text`), `b` gras, `i` italique, `u` souligné, `k` barré, `c` couleur, `h` surlignage ; une clé absente hérite de l'élément. Les morceaux invalides ou qui se chevauchent sont écartés.

### Spécifique à un type

| Type | Champs |
|---|---|
| `line`, `arrow` | `x2`, `y2` ; `ah` = `none`, `end`, `start`, `both` (pointes ; `end` par défaut pour `arrow`) ; `cn` = `straight`, `elbow`, `curve` (forme du connecteur) ; `b1`, `b2` = liaison `{ "id": "<id élément>", "i": 0-7 }` (ancre de départ / d'arrivée : 4 côtés + 4 diagonales). |
| `pen` | `points` = `[x1, y1, x2, y2, ...]` relatifs à `x`, `y` (12 000 valeurs maximum, chacune entre -10 000 000 et 10 000 000) ; `hl` = `true` pour le surligneur ; `pw` = largeur à chaque point (pinceau : une valeur par point, 0,1 - 80). |
| `image` | `alt` = description alternative (texte <= 200) ; `src` = **data-URL raster uniquement** : `data:image/(png\|jpeg\|webp\|gif);base64,...` (600 000 car. maximum). Jamais d'URL distante ni de SVG. Les images importées sont réduites à environ 170 Ko. |
| `icon` | `ic` = nom d'une icône de la bibliothèque (61 icônes). Le nom seulement, jamais de SVG. |
| `table` | `rows` (1 - 30), `cols` (1 - 12), `cells` = liste à plat de `rows x cols` textes (<= 300 car. chacun, ligne par ligne), `hd` = première ligne en en-tête (`true` par défaut). |
| `card` | Carte de données : la 1re ligne de `text` est le titre (bandeau coloré), les suivantes sont affichées en `clé : valeur` quand elles ont cette forme. |
| `frame` | Cadre / section : titre = première ligne de `text`. Il contient les éléments situés entièrement dans sa zone. L'ordre des cadres (diaporama, PDF par cadre) est l'ordre de lecture : de haut en bas par bandes d'environ 40 px, puis de gauche à droite. |
| `poly`, `image`, `icon` | `fx` = `true` : forme / image / icône retournée (miroir gauche-droite ; "haut-bas" = `fx` + rotation de 180°). |
| `sticky` | `inf` = `true` : affiche l'auteur et la date au bas de la note ; `tg` = étiquette (texte <= 24). |
| `sticky`, `rect`, `ellipse`, `poly` | `mm` = `true` pour la racine d'une carte mentale ; `mv` = `t` ou `b` pour un noeud de carte mentale posé au-dessus / en dessous de son parent (absent = branche latérale). |

## Ce que le fichier ne contient pas !

Les préférences personnelles (thème, fond, grille, favoris de couleurs, raccourcis, outils affichés) sont stockées dans le navigateur et exportées séparément ("Préférences" -> "Exporter"). L'affichage/masquage d'un calque est personnel aussi. L'historique d'annulation et les curseurs des autres participants ne sont jamais sauvegardés.

## Dans le document partagé (Yjs)

Pour information (le fichier JSON est la seule interface stable) : le document Yjs d'un projet contient ceci.

| Structure | Contenu |
|---|---|
| `elements` (`Y.Map`) | les éléments : `id` -> objet JSON ci-dessus, LWW (le dernier qui écrit gagne) par élément |
| `meta` (`Y.Map`) | `title`, `layers`, `timer` (minuteur partagé), et l'état de la réunion : `host`, `lock`, `speaker`, `announce`, `vote` (`{ max, anon, closed }`) |
| `votes` (`Y.Map`) | un vote par personne et par élément (`idÉlément\|idPersonne` -> `{ n, t }`) |
| `hands` (`Y.Map`) | les mains levées (`idPersonne` -> `{ n, t }`) |
| `hist` (`Y.Array`) | le journal des modifications, 400 entrées au plus |
| `snaps` (`Y.Map`) | les points de restauration : 14 manuels et 6 automatiques au plus, avec une empreinte FNV-1a du contenu |
| `chat` (`Y.Array`) | les messages, 300 au plus |
| `comments` (`Y.Map`) | les commentaires (`e` = élément commenté, `p` = commentaire parent, `ok` = résolu), 500 au plus |
| `trash` (`Y.Map`) | la corbeille (`id` -> `{ el, t, n, by }`) |

Rien de tout ça n'est exporté dans le JSON, à part les éléments, le titre et les calques (l'historique a son propre export, `format: "lampyris-history"`). Le même `safe()` valide tout ce qui arrive d'un pair. Le paramètre `ro=1` du lien d'invitation active le mode lecture seule (côté interface uniquement).

## Compatibilité

- Version 1 : ce document. Toute évolution **ajoutant** des champs reste en version 1 (les champs inconnus sont ignorés).
- Une évolution qui changerait le sens d'un champ existant incrémentera `version` ; l'import refusera alors proprement une version trop récente.
