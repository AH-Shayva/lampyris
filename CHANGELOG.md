# Changelog

## [0.1.0] - 2026-12-05

### Modifié
- La touche Tab parcourt désormais les éléments du tableau (si le tableau est vide : elle masque les panneaux comme avant) ; F10 masque / affiche les panneaux.

### Ajouté
- Réunion (bouton micro) : un animateur que les autres peuvent suivre, tour de parole avec mains levées, présentation des cadres. (Toujours en BETA)
- Votes sur les éléments : une voix par personne sur chaque élément, nombre de votes par personne réglable, vote anonyme possible, classement dans le panneau Réunion.
- Chat partagé avec mentions `@pseudo`, et commentaires sur les objets avec fils de discussion.
- Pointeur laser (outil Q), réactions emoji et minuteur partagé.
- Liste des participants, notifications d'arrivée et de départ, option pour masquer les curseurs ou les avatars.
- Invitation par lien, code court ou QR code, en modification ou en lecture seule. La lecture seule (`ro=1`) n'est respectée que par l'interface : elle ne protège pas contre un participant malveillant.
- Bandeau de reconnexion après une coupure, et indicateur de sauvegarde.
- Historique (bouton horloge) : qui a fait quoi, points de restauration (manuels, plus une sauvegarde automatique toutes les 10 minutes), comparaison et restauration de versions.
- Corbeille partagée pour récupérer les éléments supprimés.
- Post-it : étiquettes, tri et regroupement, agrandissement automatique quand le texte déborde, option "Auteur et date sur la note".
- Miroir horizontal / vertical (Maj+H / Maj+V) pour formes, images, icônes, dessins et traits. Le texte n'est jamais inversé.
- Modèles prêts à l'emploi dans la bibliothèque : Kanban, roadmap, rétrospective, matrice Eisenhower, matrice impact / effort, frise chronologique. (Toujours en BETA le temps de se renseigner)
- Import CSV depuis la bibliothèque ("Importer un CSV..."), compatible avec les fichiers d'Excel en français.
- Boutons "vue précédente / suivante" pour revenir sur ses déplacements dans le tableau (Alt+gauche / Alt+droite).
- Carte mentale : les noeuds créés avec le "+" du haut ou du bas restent au-dessus / en dessous de leur parent.
- Mini-carte plus grande, en bas à droite, qui montre les vraies silhouettes des éléments.
- Export PDF avec texte sélectionnable, et rendu de secours du texte tourné pour Safari.
- Accessibilité : navigation au clavier, lecteurs d'écran, taille de l'interface réglable, contraste renforcé, palette pour les daltoniens (BETA).
- Application installable (PWA) qui se recharge aussi hors ligne.
- Préférences réseau (serveurs de signalisation, STUN / TURN) et export / import de l'identité (identifiant, couleur, pseudos).
- Documentation du format de sauvegarde dans `docs/FORMAT_JSON.md` ; une sauvegarde d'une version plus récente est refusée proprement.
- Tests unitaires (`npm run test:unit`) et test dans un vrai navigateur (`npm run test:e2e`), lancés par la CI GitHub Actions. Ajout aussi d'un Dockerfile, d'un `docker-compose.yml` et de `CONTRIBUTING.md`.

### Corrigé
- Service worker : l'application est mise en cache dès la première visite et se recharge hors ligne (en-tête `Vary` pris en charge).
- Le build échouait (il manquait `updateProject`) : favoris et archives de l'accueil pas opérants.
- Erreur "`.del is not a function`" (miniature d'un tableau vide, réinitialisation des préférences).
- Barre d'outils du bas qui chevauchait le zoom sur les écrans moyens ; zoom et outils de droite superposés sur mobile.
- Carte mentale : un nouveau noeud allait toujours à droite, et les branches pouvaient changer de côté à chaque ajout. Toujours quelques bugs, à corriger plus tard.
- Un pair ne peut plus imposer un tracé de plus de 12 000 valeurs.

## [0.1.0]

Version initiale : tableau blanc infini pair-à-pair (Yjs + y-webrtc + y-indexeddb), formes, notes, texte, connecteurs, diagrammes, tableaux, bibliothèque d'icônes, calques, export PNG / SVG / JSON, accueil des projets.
