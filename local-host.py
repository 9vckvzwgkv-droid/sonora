#!/usr/bin/env python3
"""Local-only Sonora host with a tiny Server-Sent Events relay for LAN games."""

from collections import defaultdict
from functools import lru_cache, partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from queue import Empty, Queue
from urllib.parse import parse_qs, urlparse
import json
import os
import re
import socket
import subprocess
import threading
import time


ROOM_RE = re.compile(r"^[A-Z0-9]{4,8}$")
PLAYER_RE = re.compile(r"^[A-Za-z0-9._:-]{1,48}$")
connections = defaultdict(set)
connections_lock = threading.RLock()
PUBLIC_FILES = {
    "index.html", "styles.css", "src/chords.css", "manifest.json", "service-worker.js",
    "src/main.js", "src/model.js", "src/audio-engine.js", "src/store.js",
    "src/render-wav.js", "src/render-mp3.js", "src/mp3-worker.js",
    "src/game-data.js", "src/rhythm-game.js", "src/string-voice.js", "src/sample-bank.js", "src/chord-data.js",
    "assets/samples/sample-map.json",
    "assets/icons/sonora-192.png", "assets/icons/sonora-512.png",
    "assets/samples/upright-piano.wav", "assets/samples/classical-guitar.wav",
    "assets/samples/ukulele.wav", "assets/samples/picked-bass.wav",
    "assets/samples/button-accordion.wav", "assets/samples/synthesizer-percussion.wav",
    "vendor/lamejs-1.2.1.min.js",
}


def same_origin(origin, host):
    if not origin:
        return True
    try:
        parsed = urlparse(origin)
        _ = parsed.port
    except ValueError:
        return False
    return (
        parsed.scheme in {"http", "https"}
        and bool(parsed.netloc)
        and parsed.netloc.casefold() == str(host or "").casefold()
        and not parsed.username
        and not parsed.password
        and parsed.path in {"", "/"}
        and not parsed.query
        and not parsed.fragment
    )


def is_local_host(host, lan_address=None):
    """Accept only loopback names or the host's current LAN address."""
    try:
        parsed = urlparse(f"//{host or ''}")
        name = parsed.hostname
        _ = parsed.port  # Reject malformed port values in the Host header.
    except ValueError:
        return False
    if not name or parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment:
        return False
    name = name.casefold().rstrip(".")
    allowed = {"localhost", "127.0.0.1", "::1"}
    address = lan_address if lan_address is not None else local_ip()
    if address:
        allowed.add(str(address).casefold())
    return name in allowed


@lru_cache(maxsize=1)
def local_ip():
    try:
        value = subprocess.check_output(["ipconfig", "getifaddr", "en0"], text=True, timeout=1).strip()
        if value:
            return value
    except (OSError, subprocess.SubprocessError):
        pass
    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        probe.connect(("192.0.2.1", 9))
        value = probe.getsockname()[0]
        return value if not value.startswith("127.") else "127.0.0.1"
    except OSError:
        return "127.0.0.1"
    finally:
        probe.close()


class SonoraHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        if self.path.startswith("/api/"):
            super().log_message(fmt, *args)

    def send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def api_origin_allowed(self):
        if not is_local_host(self.headers.get("Host")):
            self.send_json(403, {"error": "Adresse locale refusée"})
            return False
        if same_origin(self.headers.get("Origin"), self.headers.get("Host")):
            return True
        self.send_json(403, {"error": "Origine de requête refusée"})
        return False

    def public_resource(self):
        resource = urlparse(self.path).path.lstrip("/") or "index.html"
        if resource not in PUBLIC_FILES:
            self.send_error(404, "Fichier Sonora non disponible sur le réseau")
            return False
        return True

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/") and not self.api_origin_allowed():
            return
        if parsed.path == "/api/info":
            ip = local_ip()
            self.send_json(200, {"lanAddress": f"http://{ip}:{self.server.server_port}/", "localAddress": f"http://127.0.0.1:{self.server.server_port}/"})
            return
        if parsed.path == "/api/events":
            query = parse_qs(parsed.query)
            room = query.get("room", [""])[0].upper()
            player = query.get("player", [""])[0]
            if not ROOM_RE.fullmatch(room) or not PLAYER_RE.fullmatch(player):
                self.send_json(400, {"error": "Salon ou joueur invalide"})
                return
            queue = Queue()
            connection = (player, queue, self.connection)
            with connections_lock:
                previous = [peer for peer in connections[room] if peer[0] == player]
                for old_connection in previous:
                    old_connection[1].put({"_disconnect": True})
                    connections[room].discard(old_connection)
                    try:
                        old_connection[2].shutdown(socket.SHUT_RDWR)
                    except OSError:
                        pass
                peers = list(connections[room])
                connected_players = {current_player for current_player, _, _ in peers}
                if player not in connected_players and len(connected_players) >= 2:
                    self.send_json(409, {"error": "Ce salon est complet"})
                    return
                connections[room].add(connection)
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache, no-transform")
            self.send_header("Connection", "keep-alive")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            self.wfile.write(b": Sonora local room ready\n\n")
            self.wfile.flush()
            for other_player, other_queue, _ in peers:
                if other_player != player:
                    queue.put({"type": "presence", "player": other_player, "online": True})
                    other_queue.put({"type": "presence", "player": player, "online": True})
            try:
                while True:
                    try:
                        payload = queue.get(timeout=15)
                        if payload.get("_disconnect"):
                            break
                        packet = f"event: sonora\ndata: {json.dumps(payload, separators=(',', ':'))}\n\n".encode("utf-8")
                    except Empty:
                        packet = b": ping\n\n"
                    self.wfile.write(packet)
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass
            finally:
                with connections_lock:
                    connections[room].discard(connection)
                    remaining = list(connections[room])
                    if not connections[room]:
                        connections.pop(room, None)
                if not any(other_player == player for other_player, _, _ in remaining):
                    for other_player, other_queue, _ in remaining:
                        if other_player != player:
                            other_queue.put({"type": "presence", "player": player, "online": False})
            return
        if not self.public_resource():
            return
        super().do_GET()

    def do_HEAD(self):
        if not self.public_resource():
            return
        super().do_HEAD()

    def do_POST(self):
        if urlparse(self.path).path != "/api/relay":
            self.send_json(404, {"error": "Route inconnue"})
            return
        if not self.api_origin_allowed():
            return
        if self.headers.get_content_type() != "application/json":
            self.send_json(415, {"error": "Le relais attend du JSON"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size < 2 or size > 8192:
                raise ValueError("Taille invalide")
            payload = json.loads(self.rfile.read(size))
            room = str(payload.get("room", "")).upper()
            player = str(payload.get("player", ""))
            kind = payload.get("type")
            data = payload.get("data", {})
            if not ROOM_RE.fullmatch(room) or not PLAYER_RE.fullmatch(player) or kind not in {"join", "leave", "game-start", "game-finish", "game-action"} or not isinstance(data, dict):
                raise ValueError("Événement invalide")
        except (ValueError, json.JSONDecodeError):
            self.send_json(400, {"error": "Événement invalide"})
            return
        event = {"type": kind, "player": player, "data": data, "serverNowMs": round(time.time() * 1000)}
        with connections_lock:
            peers = list(connections.get(room, ()))
            if player not in {current_player for current_player, _, _ in peers}:
                self.send_json(403, {"error": "Le joueur n'est pas connecté à ce salon"})
                return
        for other_player, queue, _ in peers:
            if other_player != player:
                queue.put(event)
        self.send_response(204)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    server = ThreadingHTTPServer(("0.0.0.0", 0), partial(SonoraHandler, directory=os.getcwd()))
    server.daemon_threads = True
    ip = local_ip()
    port = server.server_port
    print("Salon Sonora disponible sur le réseau Wi-Fi local.")
    print(f"Pour tes amis : http://{ip}:{port}/")
    print("Garde cette fenêtre ouverte. Appuie sur Ctrl+C pour arrêter le salon.\n", flush=True)
    try:
        subprocess.Popen(["open", "-a", "Safari", f"http://127.0.0.1:{port}/"])
    except OSError:
        pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSalon Sonora arrêté.")
    finally:
        server.server_close()
