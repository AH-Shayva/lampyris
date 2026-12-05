# Architecture du code

| Fichier | Rôle |
|---|---|
| `src/main.js` | Routeur : accueil si l'URL n'a pas de `#room=...`, sinon tableau |
| `src/home.js` | Page d'accueil |
| `src/board.js` | Point d'entrée du tableau : charge les modules de `src/board/` puis appelle leur `init()` dans l'ordre |
| `src/icons.js` | Icônes SVG |
| `src/shapes.js` | Catalogue des formes (géométrie, ancres sur le contour, aperçus du menu) |
| `src/board/core.js` | Document Yjs, fournisseurs réseau, éléments DOM de base, état partagé (`shared`), utilitaires et palette |
| `src/board/toolbar.js` | Barre d'outils et boutons |
| `src/board/view.js` | Vue : zoom, déplacement, historique de navigation, fond et grille |
| `src/board/render.js` | Rendu des éléments SVG (formes, texte, images, traits, tableaux) |
| `src/board/presence.js` | Curseurs et liste des participants |
| `src/board/docops.js` | Opérations sur le document : création, sélection, suppression, calques, duplication, déplacement |
| `src/board/textedit.js` | Éditeur de texte sur le tableau |
| `src/board/mindmap.js` | Cartes mentales et noeuds reliés |
| `src/board/tables.js` | Tableaux, import CSV, générateur de diagrammes |
| `src/board/arrange.js` | Rotation, miroir, groupes, alignement, listes |
| `src/board/eraser.js` | Gomme |
| `src/board/props.js` | Panneau des propriétés |
| `src/board/snap.js` | Magnétisme et repères d'alignement |
| `src/board/pointer.js` | Interactions au pointeur (dessin, déplacement, redimensionnement, sélection) |
| `src/board/clipboard.js` | Copier, couper, coller |
| `src/board/keyboard.js` | Raccourcis clavier et aide |
| `src/board/exporter.js` | Export (SVG, PNG, PDF, JSON), import, miniatures |
| `src/board/menus.js` | Menus de formes, plein écran, fond, thème |
| `src/board/libpanel.js` | Bibliothèque et menu des calques |
| `src/board/live.js` | Laser, réactions, minuteur |
| `src/board/discussion.js` | Votes, messages et commentaires |
| `src/board/a11y.js` | Accessibilité et palette de commandes |
| `src/board/stickies.js` | Notes adhésives |
| `src/board/history.js` | Historique et points de restauration |
| `src/board/meeting.js` | Réunion : animateur, suivi, annonces, mains levées, réglages des votes |
| `src/board/trash.js` | Corbeille |
| `src/board/minimap.js` | Mini-carte et présentation |
| `src/board/search.js` | Recherche |
| `src/board/wiring.js` | Branchements finaux, titre, pseudo et initialisation |
| `src/lib/model.js` | Types d'éléments, valeurs bornées et `sanitize` : tout élément reçu d'un pair ou d'un fichier passe par là avant d'être affiché |
| `src/lib/geometry.js` | Boîtes englobantes, rotation, intersection, aimantation à 45° |
| `src/lib/color.js` | Luminance, mélange de couleurs, couleur de texte lisible |
| `src/lib/csv.js` | Lecture et écriture CSV des tableaux |
| `src/lib/pdf.js` | Génération du PDF (image + texte sélectionnable) |
| `src/lib/snapshot.js` | Empreinte, lecture et comparaison des points de restauration |
| `src/lib/format.js` | Noms de fichiers, minuteur, format de sauvegarde JSON |
| `src/style.css` | Styles (accueil, tableau, dialogues) |
| `src/theme.js` | Thème et préférences locales (lues au démarrage) |
| `src/util.js` | Petits utilitaires partagés |
| `src/library.js` | Bibliothèque de modèles et d'éléments prêts à l'emploi |
| `src/identity.js` | Identifiant stable du navigateur, couleur, pseudos déjà utilisés |
| `src/store.js` | Liste locale des projets, analyse des liens d'invitation |
| `src/dialogs.js` | Boîtes de dialogue (titre, pseudo, confirmation) |

Les modules de `src/board/` partagent leurs variables modifiables via l'objet `shared` (défini dans `core.js`) ; les instructions qui branchent des écouteurs sur des éléments d'autres modules sont regroupées dans une fonction `init()` appelée depuis `src/board.js`, dans l'ordre des modules.

## À propos de l'identité

Sans compte ni serveur, "l'ordinateur" est reconnu via le stockage du navigateur (`localStorage`) :
deux navigateurs différents sur la même machine sont deux identités, et vider les données du site la réinitialise.
La liste des projets contient aussi les clés des salles : elle reste sur la machine de l'utilisateur et n'est jamais envoyée.

## Remplissage des formes

Chaque forme porte `fm` (`opaque` | `transparent` | `none`) et `fc` (couleur manuelle, ou `null` = automatique).
En automatique, la teinte est dérivée de la couleur du contour ; en manuel, la couleur choisie est utilisée telle quelle
(opaque = 100 %, transparent = 40 %). Les anciens tableaux (`fill` booléen, coins de rayon 8) restent affichés à l'identique.

## Connecteurs

Une ligne liée porte `b1` / `b2` = `{ id, i }` (forme et index d'ancre 0..7). Ses coordonnées sont réécrites dans la
même transaction Yjs que la forme déplacée (`syncBound`) : un seul pas d'annulation et le même résultat chez tous les pairs.

## Choix techniques

| Couche | Choix |
|---|---|
| Rendu | SVG maison (aucune dépendance de scène, licence MIT) |
| État | `Y.Map` d'éléments (granularité : un élément = une valeur ; Last Write Wins (LWW)) |
| Réseau | `y-webrtc` : WebRTC DataChannels, chiffrés (DTLS) + mot de passe de salle |
| Signalisation | WebSocket minimal, uniquement pour la mise en relation initiale |
| Persistance | `y-indexeddb` |
| Hébergement | Fichiers statiques (`base: './'`), n'importe quel hébergeur de pages |

## Choix de conception

### Pourquoi du P2P sans serveur central

D'autres projets de whiteboard existent déjà, mais je voulais un outil réellement privé à 100%, où aucun serveur ne voit le contenu. Il peut donc être utilisé par des laboratoires de recherche, des entreprises, ou n'importe qui en toute confidentialité.

### Pourquoi Yjs (CRDT)

Yjs est rapide, fusionne les modifs sans serveur central, et il est open source sous licence MIT.

### Pourquoi du JavaScript vanille sans framework

Je veux des pages légères et rapides, qui restent utilisables sur du vieux matériel. En plus sans framework il n'y a pas de MAJ à suivre, donc moins de maintenance.

### Pourquoi un rendu en SVG fait main

Le SVG reste net peu importe la résolution de l'écran ou le zoom + les formes sont faciles à modifier, et comme c'est léger on réduit le poids de la page et la demande pour le hardware.

### Pourquoi du LWW pour chaque élément

C'est clairement le plus simple à mettre en place et le moins demandant niveau hardware. Je sais qu'il existe de meilleures méthodes de fusion, mais elles sont bien plus compliquées et je ne sais pas les utiliser !

### Pourquoi tout est validé avant d'être affiché

Je suis un principe de base : ne jamais faire confiance aux données reçues (Never trust user input !). On évite au maximum les corruptions accidentelles de structure, et ça protège contre les injections XSS et HTML/CSS au prix d'un peu plus de calculs.
