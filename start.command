#!/usr/bin/env bash
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js n'est pas installé. Installez la version LTS : https://nodejs.org"
  open https://nodejs.org
  read -n 1 -s -r -p "Appuyez sur une touche pour fermer..."
  exit 1
fi
node launch.mjs "$@"
status=$?
[ $status -ne 0 ] && read -n 1 -s -r -p "Une erreur est survenue. Appuyez sur une touche pour fermer..."
exit $status
