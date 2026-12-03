#!/bin/zsh
set -u
cd -- "$(dirname -- "$0")"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3 est nécessaire pour héberger un salon Sonora."
  read -r "?Appuie sur Entrée pour fermer cette fenêtre."
  exit 1
fi

python3 -u local-host.py
