#!/usr/bin/env python3
"""Smoke tests for Sonora's optional two-player Wi-Fi relay."""

from functools import partial
from http.client import HTTPConnection
from pathlib import Path
import importlib.util
import json
import threading
import unittest


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("sonora_local_host", ROOT / "local-host.py")
HOST = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(HOST)


def open_events(port, room, player):
    connection = HTTPConnection("127.0.0.1", port, timeout=4)
    connection.request("GET", f"/api/events?room={room}&player={player}")
    response = connection.getresponse()
    return connection, response


def consume_ready(response):
    response.fp.readline()
    response.fp.readline()


def read_sse_event(response):
    event_type = None
    payload = None
    while True:
        line = response.fp.readline().decode("utf-8").rstrip("\r\n")
        if line.startswith("event: "):
            event_type = line[7:]
        elif line.startswith("data: "):
            payload = json.loads(line[6:])
        elif not line and payload is not None:
            return event_type, payload


class LocalHostSmokeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HOST.ThreadingHTTPServer(
            ("127.0.0.1", 0),
            partial(HOST.SonoraHandler, directory=str(ROOT)),
        )
        cls.server.daemon_threads = True
        cls.port = cls.server.server_port
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def test_api_origin_validation_and_player_id_format(self):
        self.assertTrue(HOST.same_origin(None, "127.0.0.1:8123"))
        self.assertTrue(HOST.same_origin("http://127.0.0.1:8123", "127.0.0.1:8123"))
        self.assertFalse(HOST.same_origin("https://attacker.example", "127.0.0.1:8123"))
        self.assertFalse(HOST.same_origin("null", "127.0.0.1:8123"))
        self.assertTrue(HOST.PLAYER_RE.fullmatch("sonora-1234-abcd"))
        self.assertFalse(HOST.PLAYER_RE.fullmatch("player with spaces"))

    def test_api_rejects_non_local_host_names(self):
        connection = HTTPConnection("127.0.0.1", self.port, timeout=4)
        connection.request("GET", "/api/info", headers={"Host": "sonora.attacker.example"})
        response = connection.getresponse()
        self.assertEqual(response.status, 403)
        self.assertIn(b"Adresse locale refus", response.read())
        connection.close()

    def test_only_the_app_files_are_served_on_lan(self):
        connection = HTTPConnection("127.0.0.1", self.port, timeout=4)
        connection.request("GET", "/")
        response = connection.getresponse()
        self.assertEqual(response.status, 200)
        self.assertIn(b"Sonora", response.read())
        connection.request("GET", "/src/main.js")
        self.assertEqual(connection.getresponse().status, 200)
        connection.request("GET", "/src/chords.css")
        self.assertEqual(connection.getresponse().status, 200)
        connection.request("GET", "/manifest.json")
        manifest_response = connection.getresponse()
        self.assertEqual(manifest_response.status, 200)
        self.assertIn(b'"display": "standalone"', manifest_response.read())
        connection.request("GET", "/service-worker.js")
        self.assertEqual(connection.getresponse().status, 200)
        connection.request("HEAD", "/assets/icons/sonora-192.png")
        self.assertEqual(connection.getresponse().status, 200)
        connection.request("GET", "/src/string-voice.js")
        self.assertEqual(connection.getresponse().status, 200)
        connection.request("GET", "/src/sample-bank.js")
        self.assertEqual(connection.getresponse().status, 200)
        connection.request("GET", "/src/chord-data.js")
        self.assertEqual(connection.getresponse().status, 200)
        connection.request("GET", "/assets/samples/sample-map.json")
        manifest_response = connection.getresponse()
        self.assertEqual(manifest_response.status, 200)
        self.assertIn(b'"piano"', manifest_response.read())
        connection.request("HEAD", "/assets/samples/classical-guitar.wav")
        sample_response = connection.getresponse()
        self.assertEqual(sample_response.status, 200)
        self.assertGreater(int(sample_response.getheader("Content-Length", "0")), 1000000)
        connection.request("GET", "/tests/capture-site.mjs")
        self.assertEqual(connection.getresponse().status, 404)
        connection.request("GET", "/package.json")
        self.assertEqual(connection.getresponse().status, 404)
        connection.close()

    def test_two_players_receive_presence_and_shared_start(self):
        host_connection, host_response = open_events(self.port, "SONORA", "host-player")
        guest_connection = None
        extra_connection = None
        try:
            self.assertEqual(host_response.status, 200)
            consume_ready(host_response)

            guest_connection, guest_response = open_events(self.port, "SONORA", "guest-player")
            self.assertEqual(guest_response.status, 200)
            consume_ready(guest_response)
            _, guest_presence = read_sse_event(guest_response)
            _, host_presence = read_sse_event(host_response)
            self.assertEqual(guest_presence["player"], "host-player")
            self.assertTrue(guest_presence["online"])
            self.assertEqual(host_presence["player"], "guest-player")
            self.assertTrue(host_presence["online"])

            connection = HTTPConnection("127.0.0.1", self.port, timeout=4)
            packet = json.dumps({
                "room": "SONORA",
                "player": "host-player",
                "type": "game-start",
                "data": {"songId": "aurore-clemente", "mode": "memory"},
            })
            connection.request("POST", "/api/relay", packet, {"Content-Type": "application/json"})
            self.assertEqual(connection.getresponse().status, 204)
            _, start_event = read_sse_event(guest_response)
            self.assertEqual(start_event["type"], "game-start")
            self.assertEqual(start_event["data"]["mode"], "memory")

            action_packet = json.dumps({
                "room": "SONORA",
                "player": "host-player",
                "type": "game-action",
                "data": {"index": 2, "note": 64, "hit": True},
            })
            connection = HTTPConnection("127.0.0.1", self.port, timeout=4)
            connection.request("POST", "/api/relay", action_packet, {"Content-Type": "application/json"})
            self.assertEqual(connection.getresponse().status, 204)
            _, action_event = read_sse_event(guest_response)
            self.assertEqual(action_event["type"], "game-action")
            self.assertEqual(action_event["data"]["index"], 2)
            connection.close()
            connection.close()

            extra_connection, extra_response = open_events(self.port, "SONORA", "third-player")
            self.assertEqual(extra_response.status, 409)
        finally:
            if guest_connection:
                guest_connection.close()
            if extra_connection:
                extra_connection.close()
            host_connection.close()

    def test_reconnecting_player_replaces_its_old_event_stream(self):
        host_connection, host_response = open_events(self.port, "REJOIN", "host-player")
        guest_connection, guest_response = open_events(self.port, "REJOIN", "guest-player")
        replacement_connection = None
        try:
            self.assertEqual(host_response.status, 200)
            self.assertEqual(guest_response.status, 200)
            consume_ready(host_response)
            consume_ready(guest_response)
            read_sse_event(guest_response)
            read_sse_event(host_response)

            replacement_connection, replacement_response = open_events(self.port, "REJOIN", "guest-player")
            self.assertEqual(replacement_response.status, 200)
            consume_ready(replacement_response)
            _, replacement_presence = read_sse_event(replacement_response)
            _, host_presence = read_sse_event(host_response)
            self.assertTrue(replacement_presence["online"])
            self.assertTrue(host_presence["online"])
            with HOST.connections_lock:
                active_guest_streams = [peer for peer in HOST.connections["REJOIN"] if peer[0] == "guest-player"]
            self.assertEqual(len(active_guest_streams), 1)

            # getresponse() detaches the streaming socket; readline() already
            # uses the timeout configured on HTTPConnection in open_events().
            try:
                old_stream_data = guest_response.fp.readline()
            except (ConnectionResetError, ConnectionAbortedError):
                old_stream_data = b""
            self.assertEqual(old_stream_data, b"")
        finally:
            host_connection.close()
            guest_connection.close()
            if replacement_connection:
                replacement_connection.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
