# Contribuer à Lampyris

Merci d'avance ! Issues et pull requests sont les bienvenues !

## Mise en route

```bash
npm install
npm run dev          # serveur de développement (http://localhost:5173)
npm run signaling    # (autre terminal) serveur de signalisation local, ws://localhost:4444
npm run test:unit   # tests unitaires (rapides, sans navigateur)
npm test             # tests unitaires puis tests de non-régression dans un vrai navigateur
```

Pour les tests : `npx playwright install chromium` une fois (ou `CHROME_PATH=/chemin/vers/chrome npm test`).
Deux onglets du même navigateur se synchronisent sans serveur (BroadcastChannel) ; pour tester avec de vrais pairs distants, lancer le serveur de signalisation et ouvrir le lien d'invitation sur un autre appareil.

## Principes du projet

- **JavaScript "vanille"** : pas de framework d'interface. Une dépendance se justifie ou bien ne s'ajoute pas !
- **Aucune confiance envers les données reçues** (pair, fichier, collage) : tout passe par `safe()` avant d'être dessiné. Les images sont des data-URL raster, les icônes ne stockent que leur nom, aucun HTML n'est interprété. Un nouveau champ d'élément doit être validé dans `safe()` **ET** documenté dans [`docs/FORMAT_JSON.md`](docs/FORMAT_JSON.md).
- **Local-first** : tout doit marcher hors connexion ; rien n'est envoyé à un serveur central.
- **Préférences personnelles** (thème, fond, raccourcis...) : dans le navigateur, jamais dans le document partagé.
- Le mode sombre inverse seulement l'affichage : les couleurs d'origine restent dans les données et à l'export.

## Structure

Voir le tableau des fichiers dans [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). La logique pure (validation des données, géométrie, CSV, PDF, empreintes) est dans `src/lib/`, sans accès au navigateur pour pouvoir être testée seule. Le tableau est découpé en modules dans `src/board/` (`core.js` en est la base, sans dépendance vers les autres) ; `src/board.js` ne fait que les charger. Une variable modifiable partagée entre modules passe par l'objet `shared` de `core.js`, et un branchement d'écouteur dépendant d'un autre module va dans la fonction `init()` du module.

## Avant d'ouvrir une pull request

1. `npm run format:check` passe (sinon `npm run format`) et `npm run build` passe sans erreur.
2. `npm test` passe. Une nouvelle fonctionnalité ou un bug corrigé ajoute son test : dans `tests/unit/` pour de la logique sans interface (de préférence, placée dans `src/lib/`), et dans `tests/smoke.mjs` pour un comportement visible dans le navigateur (même s'il est court !).
3. Si le format de sauvegarde change : mettre à jour `docs/FORMAT_JSON.md` (un ajout de champ reste en version 1 ; un changement de sens incrémente `version`) et la section correspondante du `CHANGELOG.md`.
4. Décrivez le changement et la façon dont vous l'avez vérifié, avec un screenshot de préférence pour tout changement visuel.

## Signaler un bug

Merci d'indiquer : appareil, navigateur et version, étapes pour reproduire, comportement attendu, comportement observé, et erreur de la console (F12) si elle existe. Un fichier de sauvegarde JSON qui reproduit le problème aide beaucoup (pensez à retirer les données personnelles avant de le joindre). Pour un bug visuel, une capture d'écran et la résolution de votre écran aident beaucoup !

ATTENTION : Pour une faille de sécurité, ne PAS publier les détails dans une issue publique ! CONTACTEZ d'abord les mainteneurs !
Pour ça, utilisez l'onglet Security du dépôt puis "Report a vulnerability" (le message reste privé entre vous et les mainteneurs).

## Licence

En contribuant, vous acceptez que votre contribution soit publiée sous licence [MIT](LICENSE).
