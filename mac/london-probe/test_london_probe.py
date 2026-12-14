"""Tests for the drop detector in london_probe.py (run: python3 -m unittest)."""
import socket
import tempfile
import time
import unittest
from pathlib import Path

import threading

from london_probe import (
    Detector,
    Outbox,
    Sample,
    connect_ms,
    current_wifi,
    syslog_line,
    tcp_reachable,
    vpn_interfaces,
    wifi_fields,
)


def s(t, flint=True, public=True, dns=None):
    return Sample(t=t, flint=flint, public=public, dns=dns)


class DetectorTest(unittest.TestCase):
    """Thresholds are in seconds; samples arrive every 10 s, every 2 s after a failure."""

    def feed(self, samples):
        d = Detector(drop_after=30, dns_drop_after=30)
        events = []
        for x in samples:
            ev = d.observe(x)
            if ev:
                events.append(ev)
        return d, events

    def test_blip_under_30s_is_not_a_drop(self):
        samples = [s(0)] + [s(t, public=False) for t in range(10, 40, 2)] + [s(40)]
        _, events = self.feed(samples)
        self.assertEqual(events, [])

    def test_public_loss_of_30s_with_flint_up_is_internet_drop(self):
        samples = [s(0)] + [s(t, public=False) for t in range(10, 44, 2)] + [s(44)]
        _, events = self.feed(samples)
        self.assertEqual(len(events), 1)
        ev = events[0]
        self.assertEqual(ev.layer, "internet")
        self.assertEqual(ev.start, 10)
        self.assertEqual(ev.end, 44)
        self.assertEqual(ev.duration_s, 34)

    def test_flint_unreachable_is_wifi_drop(self):
        samples = [s(t, flint=False, public=False) for t in range(0, 32, 2)] + [s(32)]
        _, events = self.feed(samples)
        self.assertEqual([e.layer for e in events], ["wifi"])

    def test_wifi_wins_if_flint_drops_at_any_point_of_the_drop(self):
        samples = [s(t, public=False) for t in range(0, 32, 2)]
        samples[3] = s(6, flint=False, public=False)
        _, events = self.feed(samples + [s(32)])
        self.assertEqual([e.layer for e in events], ["wifi"])

    def test_dns_failing_for_30s_with_connections_ok_is_client_dns_drop(self):
        samples = [s(t, dns=False) for t in range(0, 32, 2)] + [s(32, dns=True)]
        _, events = self.feed(samples)
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0].layer, "client-dns")
        self.assertEqual(events[0].start, 0)
        self.assertEqual(events[0].end, 32)

    def test_short_dns_failure_is_not_a_drop(self):
        _, events = self.feed([s(0, dns=False), s(2, dns=False), s(4, dns=True)])
        self.assertEqual(events, [])

    def test_dns_is_not_judged_while_public_is_down(self):
        samples = [s(t, public=False, dns=False) for t in range(0, 32, 2)] + [s(32, dns=True)]
        _, events = self.feed(samples)
        self.assertEqual([e.layer for e in events], ["internet"])

    def test_drop_id_is_stable_and_prefixed(self):
        samples = [s(t, public=False) for t in range(100, 132, 2)] + [s(132)]
        _, events = self.feed(samples)
        self.assertEqual(events[0].drop_id, "100")

    def test_active_reports_drop_in_progress(self):
        d, _ = self.feed([s(t, public=False) for t in range(0, 32, 2)])
        self.assertTrue(d.active)

    def test_pending_after_any_failure_and_clear_after_recovery(self):
        d, _ = self.feed([s(0), s(10, public=False)])
        self.assertTrue(d.pending)
        d.observe(s(12))
        self.assertFalse(d.pending)
        d.observe(s(20, dns=False))
        self.assertTrue(d.pending)
        d.observe(s(22, dns=True))
        self.assertFalse(d.pending)


class CurrentWifiTest(unittest.TestCase):
    def test_keeps_only_the_current_network_block(self):
        text = """Wi-Fi:
      Supported Channels: 1 (2GHz), 2 (2GHz), 36 (5GHz)
      Current Network Information:
        <redacted>:
          PHY Mode: 802.11ax
          Channel: 44 (5GHz, 80MHz)
          Signal / Noise: -38 dBm / -92 dBm
          Transmit Rate: 1201
      Other Local Wi-Fi Networks:
        Neighbour:
          Channel: 1 (2GHz, 20MHz)
"""
        out = current_wifi(text)
        self.assertIn("Channel: 44 (5GHz, 80MHz)", out)
        self.assertIn("Signal / Noise: -38 dBm / -92 dBm", out)
        self.assertNotIn("Supported Channels", out)
        self.assertNotIn("Neighbour", out)

    def test_not_associated_returns_marker(self):
        self.assertEqual(current_wifi("Wi-Fi:\n  Status: Off\n"), "(no current network)")


class TcpReachableTest(unittest.TestCase):
    def test_listening_port_is_reachable(self):
        srv = socket.socket()
        srv.bind(("127.0.0.1", 0))
        srv.listen(1)
        try:
            self.assertTrue(tcp_reachable("127.0.0.1", srv.getsockname()[1]))
        finally:
            srv.close()

    def test_refused_port_still_proves_the_path(self):
        s = socket.socket()
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
        s.close()
        self.assertTrue(tcp_reachable("127.0.0.1", port))

    def test_silent_address_is_not_reachable(self):
        self.assertFalse(tcp_reachable("192.0.2.1", 80, timeout=0.3))



WIFI_BLOCK = """          Current Network Information:
            <redacted>:
              PHY Mode: 802.11ax
              Channel: 44 (5GHz, 80MHz)
              Country Code: GB
              Network Type: Infrastructure
              Security: WPA2 Personal
              Signal / Noise: -36 dBm / -91 dBm
              Transmit Rate: 864
              MCS Index: 11"""


class WifiFieldsTest(unittest.TestCase):
    def test_parses_the_numbers_of_the_current_network(self):
        self.assertEqual(wifi_fields(WIFI_BLOCK), {
            "phy": "802.11ax", "channel": "44 (5GHz, 80MHz)",
            "signal_dbm": -36, "noise_dbm": -91, "tx_rate_mbps": 864, "mcs": 11,
        })

    def test_no_network_gives_no_fields(self):
        self.assertEqual(wifi_fields("(no current network)"), {})


IFCONFIG = """lo0: flags=8049<UP,LOOPBACK,RUNNING,MULTICAST> mtu 16384
\tinet 127.0.0.1 netmask 0xff000000
en0: flags=8863<UP,BROADCAST,SMART,RUNNING,SIMPLEX,MULTICAST> mtu 1500
\tinet 192.168.8.187 netmask 0xffffff00 broadcast 192.168.8.255
utun0: flags=8051<UP,POINTOPOINT,RUNNING,MULTICAST> mtu 1380
\tinet6 fe80::1%utun0 prefixlen 64 scopeid 0x10
utun4: flags=8051<UP,POINTOPOINT,RUNNING,MULTICAST> mtu 1400
\tinet 10.20.30.40 --> 10.20.30.40 netmask 0xffffffff
"""


class VpnInterfacesTest(unittest.TestCase):
    def test_only_tunnels_with_an_ipv4_address_count(self):
        self.assertEqual(vpn_interfaces(IFCONFIG), ["utun4"])


class SyslogLineTest(unittest.TestCase):
    def test_rfc3164_line_with_json_message(self):
        # 2026-12-04 09:05:07 local time; the day is space-padded.
        t = time.mktime((2026, 12, 4, 9, 5, 7, 0, 0, -1))
        line = syslog_line("anca-mba-london", {"kind": "sample", "t": 1}, t)
        self.assertEqual(line, '<14>Dec  4 09:05:07 anca-mba-london london-probe: {"kind": "sample", "t": 1}\n')

    def test_a_long_message_is_cut_to_fit_one_syslog_line(self):
        line = syslog_line("h", {"snapshot": "x" * 20000}, 0)
        self.assertLessEqual(len(line.encode()), 8000)
        self.assertTrue(line.endswith("\n"))
        self.assertEqual(line.count("\n"), 1)


class Collector:
    """A TCP listener that records the lines it receives."""

    def __init__(self):
        self.srv = socket.socket()
        self.srv.bind(("127.0.0.1", 0))
        self.srv.listen(5)
        self.port = self.srv.getsockname()[1]
        self.data = b""
        threading.Thread(target=self._serve, daemon=True).start()

    def _serve(self):
        while True:
            try:
                c, _ = self.srv.accept()
            except OSError:
                return
            with c:
                while True:
                    b = c.recv(65536)
                    if not b:
                        break
                    self.data += b

    def lines(self, n, timeout=2.0):
        end = time.time() + timeout
        while time.time() < end and self.data.count(b"\n") < n:
            time.sleep(0.02)
        return self.data.decode().splitlines()

    def close(self):
        self.srv.close()


class OutboxTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.queue = Path(self.dir.name) / "queue.txt"

    def tearDown(self):
        self.dir.cleanup()

    def test_lines_reach_the_collector_in_order(self):
        c = Collector()
        try:
            box = Outbox("127.0.0.1", c.port, self.queue)
            box.put("a\n")
            box.put("b\n")
            box.flush()
            self.assertEqual(c.lines(2), ["a", "b"])
            self.assertFalse(self.queue.exists())
        finally:
            c.close()

    def test_lines_wait_while_the_collector_is_down_and_go_later(self):
        s = socket.socket()
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
        s.close()
        box = Outbox("127.0.0.1", port, self.queue)
        box.put("a\n")
        box.flush()
        self.assertEqual(self.queue.read_text(), "a\n")
        c = Collector.__new__(Collector)
        c.srv = socket.socket()
        c.srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        c.srv.bind(("127.0.0.1", port))
        c.srv.listen(5)
        c.port, c.data = port, b""
        threading.Thread(target=c._serve, daemon=True).start()
        try:
            box.put("b\n")
            box.flush()
            self.assertEqual(c.lines(2), ["a", "b"])
        finally:
            c.close()

    def test_the_queue_keeps_only_the_newest_lines(self):
        box = Outbox("192.0.2.1", 514, self.queue, max_lines=3, timeout=0.2)
        for x in "abcde":
            box.put(x + "\n")
        self.assertEqual(self.queue.read_text(), "c\nd\ne\n")


class ConnectMsTest(unittest.TestCase):
    def test_time_to_a_listening_port(self):
        srv = socket.socket()
        srv.bind(("127.0.0.1", 0))
        srv.listen(1)
        try:
            ms = connect_ms("127.0.0.1", srv.getsockname()[1])
            self.assertIsNotNone(ms)
            self.assertGreaterEqual(ms, 0)
        finally:
            srv.close()

    def test_silent_address_gives_none(self):
        self.assertIsNone(connect_ms("192.0.2.1", 80, timeout=0.3))


if __name__ == "__main__":
    unittest.main()
