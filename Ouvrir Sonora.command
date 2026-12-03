#!/bin/zsh
set -u
cd -- "$(dirname -- "$0")"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3 est nécessaire pour lancer Sonora."
  echo "Installe Python 3, puis relance ce fichier."
  read -r "?Appuie sur Entrée pour fermer cette fenêtre."
  exit 1
fi

python3 -u - <<'PY'
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import subprocess
import sys

handler = partial(SimpleHTTPRequestHandler, directory=os.getcwd())
port = 8765
try:
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
except OSError:
    print(f"Le port local {port} est déjà utilisé. Ferme l'autre instance de Sonora, puis relance ce fichier.")
    input("Appuie sur Entrée pour fermer cette fenêtre.")
    sys.exit(1)
url = f"http://127.0.0.1:{server.server_port}/"

print("Sonora est lancé en local.")
print(f"Adresse : {url}")
print("Garde cette fenêtre ouverte. Appuie sur Ctrl+C pour arrêter le studio.\n", flush=True)

try:
    subprocess.run(["open", "-a", "Safari", url], check=True)
except (OSError, subprocess.CalledProcessError):
    print("Safari n'a pas pu s'ouvrir automatiquement. Copie l'adresse ci-dessus dans Safari.")

try:
    server.serve_forever()
except KeyboardInterrupt:
    print("\nServeur Sonora arrêté.")
finally:
    server.server_close()
PY
