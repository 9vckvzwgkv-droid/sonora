#!/usr/bin/env python3
"""Pure checks for the local relay's browser-origin and player validation."""

import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("sonora_local_host", ROOT / "local-host.py")
HOST = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(HOST)


class HostSecurityTests(unittest.TestCase):
    def test_same_origin_and_non_browser_requests(self):
        self.assertTrue(HOST.same_origin(None, "127.0.0.1:8123"))
        self.assertTrue(HOST.same_origin("http://127.0.0.1:8123", "127.0.0.1:8123"))
        self.assertFalse(HOST.same_origin("https://attacker.example", "127.0.0.1:8123"))
        self.assertFalse(HOST.same_origin("null", "127.0.0.1:8123"))
        self.assertFalse(HOST.same_origin("http://user@127.0.0.1:8123", "127.0.0.1:8123"))
        self.assertFalse(HOST.same_origin("http://[malformed", "127.0.0.1:8123"))

    def test_api_host_must_be_loopback_or_the_current_lan_address(self):
        self.assertTrue(HOST.is_local_host("127.0.0.1:8123", "192.168.1.25"))
        self.assertTrue(HOST.is_local_host("localhost:8123", "192.168.1.25"))
        self.assertTrue(HOST.is_local_host("192.168.1.25:8123", "192.168.1.25"))
        self.assertFalse(HOST.is_local_host("sonora.attacker.example:8123", "192.168.1.25"))
        self.assertFalse(HOST.is_local_host("192.168.1.25.attacker.example:8123", "192.168.1.25"))
        self.assertFalse(HOST.is_local_host("user@127.0.0.1:8123", "192.168.1.25"))

    def test_player_identifiers_are_bounded_and_url_safe(self):
        self.assertRegex("sonora-1234-abcd", HOST.PLAYER_RE)
        self.assertRegex("player:2", HOST.PLAYER_RE)
        self.assertNotRegex("player with spaces", HOST.PLAYER_RE)
        self.assertNotRegex("x" * 49, HOST.PLAYER_RE)


if __name__ == "__main__":
    unittest.main(verbosity=2)
