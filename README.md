# Lampyris

Un tableau blanc infini et collaboratif qui tourne dans le navigateur, sans compte et sans serveur central. Les participants échangent directement entre eux grâce à WebRTC et leurs modifications sont fusionnées avec [Yjs](https://yjs.dev). Un serveur de signalisation très léger sert à mettre les navigateurs en relation au départ.

Lampyris s'adresse à ceux qui veulent un outil qu'ils peuvent héberger eux-mêmes ou ouvrir en local, avec des données qui restent dans les navigateurs des participants.

![Prise de note](docs/img/lampyris_2.png)
![Logigramme](docs/img/lampyris_1.png)
![Mode présentation](docs/img/lampyris_3.png)

## Fonctionnalités

- Écrire des notes, du texte, des formes, des lignes et des flèches aimantées, dessiner à main levée, insérer des images et des icônes...
- Travailler à plusieurs : curseurs et sélections des autres participants, laser de présentation, votes, commentaires, messages
- Revenir en arrière : annuler / rétablir, corbeille, points de restauration avec comparaison
- Exporter en PNG, SVG, PDF avec texte sélectionnable, JSON, et réimporter une sauvegarde (format décrit dans [`docs/FORMAT_JSON.md`](docs/FORMAT_JSON.md))
- Le tableau est conservé dans le navigateur avec IndexedDB et l'application s'installe comme PWA

## BETA

- Construire des cartes mentales, des tableaux (avec import CSV) et des diagrammes
- Modèles prêts à l'emploi : Kanban, roadmap, rétrospective, matrice d'Eisenhower, matrice impact / effort
- Mode réunion (animateur, tour de parole, présentation des cadres définis à l'avance)
- Mode sombre, raccourcis personnalisables

## Installation

[Node.js](https://nodejs.org) 18 ou plus est requis pour utiliser Lampyris

```bash
git clone https://github.com/AH-Shayva/lampyris.git
cd lampyris
npm install
npm start
```

`npm start` lance un serveur de signalisation local sur le port 4444 et le serveur de développement, puis ouvre le navigateur. On peut également lancer en utilisant `start.bat` (Windows), `start.command` (macOS), ou `./start.sh` (Linux).

### Autres commandes

| Commande | Effet |
|---|---|
| `npm run dev` | serveur de développement seul (http://localhost:5173) |
| `npm run build` | compile dans `dist/`, déployable sur n'importe quel hébergeur de fichiers statiques |
| `npm run signaling` | serveur de signalisation seul (`ws://localhost:4444`) |
| `npm test` | tests unitaires puis test dans un vrai navigateur (la première fois, lancer `npx playwright install chromium`) |

Options du lanceur : `node launch.mjs --no-signaling`, `--no-open`, ou `build`.

## Utilisation

1. Depuis l'accueil, créez ou sélectionnez un projet et choisissez un pseudo
2. Cliquez sur "Inviter" ou sur l'icône de lien dans la liste de l'accueil pour copier le lien d'invitation. Il contient l'identifiant de la salle et sa clé (`#room=...&key=...`) dans une partie du lien que le navigateur n'envoie à aucun serveur
3. Les personnes qui ouvrent le lien rejoignent le même tableau (pour tester seul, on peut ouvrir le lien dans un second onglet)

Les tableaux sont enregistrés localement (retrouvables depuis la liste de l'accueil).

## Serveur de signalisation

Par défaut, l'application utilise le serveur public de `y-webrtc`. Pour ne dépendre de personne, il faut héberger le sien (`npm run signaling`) et l'indiquer de l'une de ces façons :

- dans le lien : `#sig=ws://localhost:4444` (il sera mémorisé ensuite) OU
- dans "Préférences" puis "Réseau" OU
- à la compilation, avec la variable `VITE_SIGNALING`

Sur un réseau d'entreprise ou en 4G la connexion directe peut échouer. Il faut alors ajouter un relais TURN dans "Préférences" puis "Réseau".

## Docker

```bash
docker compose up -d --build
```

L'application est servie sur http://localhost:8080 et le serveur de signalisation sur `ws://localhost:4444`. Derrière HTTPS, indiquez l'adresse publique de la signalisation :

```bash
SIGNALING_URL=wss://signal.exemple.org docker compose up -d --build
```

## Limites actuelles

- Il n'y a pas de serveur qui garde le tableau. Pour échanger, au moins deux personnes doivent être connectées en même temps. Comme chacun garde sa copie dans son navigateur, vider les données du site la supprime (donc pensez à exporter une sauvegarde JSON !)
- Pas de comptes ni de droits : toute personne qui a le lien peut modifier le tableau
- La fusion se fait élément par élément : si deux personnes modifient le même élément en même temps, la dernière modification l'emportera (Last Write Wins)
- Les tests tournent sous Chromium. Firefox et Safari n'ont pas été vérifiés de façon systématique. Idem pour le fonctionnement sur Linux et Mac (développement fait sous Windows 11)
- L'interface est en français uniquement

## Contribuer

Les issues et les pull requests sont les bienvenues ! Voir [CONTRIBUTING.md](CONTRIBUTING.md) pour lancer le projet, les tests et la mise en forme. L'organisation du code est décrite dans [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), et les changements dans le [CHANGELOG](CHANGELOG.md).

Si quelque chose ne s'affiche pas ou si la barre d'outils est vide, merci d'ouvrir la console du navigateur (F12) et de joindre l'erreur à votre signalement.

## Feuille de route

À noter que les fonctionnalités futures sont faites en fonction de ce que j'ai envie de faire sur le moment, alors il ne faut pas s'attendre à ce que les fonctionnalités suivantes soient ajoutées dans l'ordre !

- Découverte des pairs sans serveur de signalisation (DHT, trackers WebTorrent)
- Fusion au niveau des propriétés d'un élément et texte collaboratif (`Y.Text`)
- Traduction du projet dans d'autres langues
- Protection anti-spam

## Licence

[MIT](LICENSE) (c) Aurélien Held (AH-Shayva) et les contributeurs de Lampyris.
