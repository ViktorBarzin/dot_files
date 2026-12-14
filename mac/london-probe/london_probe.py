#!/usr/bin/python3
"""London laptop probe (launchd agent): Wi-Fi and internet quality as one Mac sees it.

Runs only while the Mac is on the London Flint's network (default gateway
192.168.8.1 or 192.168.9.1). It sends two kinds of line, as JSON in RFC3164
syslog over TCP to alloy-syslog (10.0.20.208:514), which labels them
{job="syslog", host=<--host>, app="london-probe"}:

  sample  once a minute: Wi-Fi channel, signal, noise and rate; TCP connect
          time to the Flint and to 1.1.1.1; DNS lookup time through the
          Flint; the VPN tunnels that are up.
  drop    one per drop of 30 s or more, sent when the drop ends, with its
          layer (below), the checks around it and a snapshot of routes, DNS
          and Wi-Fi taken when it began.

Drop detection: every 10 seconds it opens TCP connections to the Flint and to
two public IPs from different providers, and every 30 seconds it asks the
Flint's DNS for a name; after a failure it rechecks every 2 seconds. TCP, not
ping: one-shot pings out of the London WAN have been lost while TCP was fine.

  wifi        the Flint itself stopped answering (the Mac's own link)
  internet    the Flint answers, the internet does not
  client-dns  connections work, the Flint's DNS does not answer the Mac

Lines that cannot be sent wait in a queue file and go out when the path
returns. Loki stamps them on arrival; each carries its own time "t".
Design and history: infra docs/architecture/london-site.md, "Monitoring".

Python 3.9 (the macOS system interpreter), standard library only.
"""
import argparse
import collections
import concurrent.futures
import json
import os
import re
import socket
import subprocess
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Deque, Dict, List, Optional, Union

FLINT_GATEWAYS = ("192.168.8.1", "192.168.9.1")
CHECK_EVERY = 10  # seconds between checks while healthy
RECHECK_EVERY = 2  # seconds between checks after a failure, to time the drop
DNS_EVERY = 30
SAMPLE_EVERY = 60
FLINT_PORT = 80  # GL admin UI
PUBLIC = (("1.1.1.1", 80), ("8.8.8.8", 443))
DNS_NAME = "example.com"
SYSLOG_IP = "10.0.20.208"  # alloy-syslog, through the tunnel
SYSLOG_PORT = 514
MAX_LINE = 8000  # bytes; alloy's syslog listener takes up to 8192
STATE_DIR = Path.home() / "Library" / "Application Support" / "london-probe"
QUEUE = STATE_DIR / "queue.txt"

Json = Union[None, bool, int, float, str, List["Json"], Dict[str, "Json"]]


@dataclass
class Sample:
    t: int
    flint: bool
    public: bool
    dns: Optional[bool] = None  # None = not checked this time


@dataclass
class Drop:
    start: int
    end: int
    layer: str
    samples: List[Dict[str, Json]] = field(default_factory=list)
    snapshot: str = ""

    @property
    def drop_id(self) -> str:
        return str(self.start)

    @property
    def duration_s(self) -> int:
        return self.end - self.start


class Detector:
    """Turns samples into finished drops."""

    def __init__(self, drop_after: int = 30, dns_drop_after: int = 30) -> None:
        self.drop_after = drop_after
        self.dns_drop_after = dns_drop_after
        self.first_fail: Optional[int] = None
        self.flint_failed = False
        self.dns_first_fail: Optional[int] = None
        self.current: Optional[Drop] = None
        self.recent: Deque[Sample] = collections.deque(maxlen=30)

    @property
    def active(self) -> bool:
        return self.current is not None

    @property
    def pending(self) -> bool:
        """A check has failed and not yet recovered: time to recheck fast."""
        return self.first_fail is not None or self.dns_first_fail is not None

    def observe(self, x: Sample) -> Optional[Drop]:
        self.recent.append(x)
        if not x.public:
            if self.first_fail is None:
                self.first_fail = x.t
            if not x.flint:
                self.flint_failed = True
            if self.current is None and x.t - self.first_fail >= self.drop_after:
                self.current = Drop(start=self.first_fail, end=x.t, layer="")
            if self.current is not None and self.current.layer != "client-dns":
                self.current.layer = "wifi" if self.flint_failed else "internet"
            return None

        finished = None
        if self.current is not None and self.current.layer in ("wifi", "internet"):
            finished = self._finish(x.t)
        self.first_fail = None
        self.flint_failed = False

        if x.dns is True:
            if self.current is not None and self.current.layer == "client-dns":
                finished = self._finish(x.t)
            self.dns_first_fail = None
        elif x.dns is False:
            if self.dns_first_fail is None:
                self.dns_first_fail = x.t
            if self.current is None and x.t - self.dns_first_fail >= self.dns_drop_after:
                self.current = Drop(start=self.dns_first_fail, end=x.t, layer="client-dns")
        return finished

    def _finish(self, t: int) -> Drop:
        drop = self.current
        assert drop is not None
        drop.end = t
        drop.samples = [dict(s.__dict__) for s in self.recent]
        self.current = None
        return drop


def current_wifi(system_profiler_text: str) -> str:
    """The "Current Network Information" block: channel, signal/noise, rate."""
    lines = system_profiler_text.splitlines()
    for i, line in enumerate(lines):
        if line.strip() == "Current Network Information:":
            block = []
            for rest in lines[i:]:
                if rest.strip() == "Other Local Wi-Fi Networks:":
                    break
                block.append(rest)
            return "\n".join(block)
    return "(no current network)"


def wifi_fields(block: str) -> Dict[str, Json]:
    """The numbers of a current_wifi() block."""
    out: Dict[str, Json] = {}
    for line in block.splitlines():
        key, _, value = line.strip().partition(": ")
        if key == "PHY Mode":
            out["phy"] = value
        elif key == "Channel":
            out["channel"] = value
        elif key == "Signal / Noise":
            m = re.match(r"(-?\d+) dBm / (-?\d+) dBm", value)
            if m:
                out["signal_dbm"], out["noise_dbm"] = int(m.group(1)), int(m.group(2))
        elif key == "Transmit Rate" and value.isdigit():
            out["tx_rate_mbps"] = int(value)
        elif key == "MCS Index" and value.isdigit():
            out["mcs"] = int(value)
    return out


def vpn_interfaces(ifconfig_text: str) -> List[str]:
    """Tunnel interfaces (utun, ppp, ipsec) that hold an IPv4 address."""
    found: List[str] = []
    name = ""
    for line in ifconfig_text.splitlines():
        if line and not line[0].isspace():
            name = line.split(":", 1)[0]
        elif line.strip().startswith("inet ") and re.match(r"(utun|ppp|ipsec)\d+$", name):
            if name not in found:
                found.append(name)
    return found


def syslog_line(host: str, msg: Dict[str, Json], t: float) -> str:
    """One RFC3164 line, facility user, severity info, cut to MAX_LINE bytes."""
    stamp = time.strftime("%b %e %H:%M:%S", time.localtime(t))
    head = f"<14>{stamp} {host} london-probe: "
    body = json.dumps(msg)
    room = MAX_LINE - len(head.encode()) - 1
    if len(body.encode()) > room:
        body = body.encode()[:room].decode(errors="ignore")
    return head + body + "\n"


class Outbox:
    """Sends syslog lines over TCP; keeps those it cannot send in a file."""

    def __init__(self, host: str, port: int, queue: Path, max_lines: int = 20000, timeout: float = 3.0) -> None:
        self.host, self.port, self.queue = host, port, queue
        self.max_lines, self.timeout = max_lines, timeout

    def put(self, line: str) -> None:
        self.queue.parent.mkdir(parents=True, exist_ok=True)
        lines = self._pending() + [line]
        self._save(lines[-self.max_lines:])

    def flush(self) -> bool:
        """Send every queued line; False if the collector could not be reached."""
        lines = self._pending()
        if not lines:
            return True
        try:
            with socket.create_connection((self.host, self.port), timeout=self.timeout) as s:
                s.sendall("".join(lines).encode())
        except OSError:
            return False
        self.queue.unlink()
        return True

    def _pending(self) -> List[str]:
        if not self.queue.exists():
            return []
        return [x + "\n" for x in self.queue.read_text().splitlines() if x]

    def _save(self, lines: List[str]) -> None:
        tmp = self.queue.with_suffix(".tmp")
        tmp.write_text("".join(lines))
        tmp.replace(self.queue)


# ---- I/O: everything below talks to the machine and the network ----------


def run(cmd: List[str], timeout: float = 3) -> "subprocess.CompletedProcess[str]":
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(cmd, 124, "", "timeout")


def tcp_reachable(host: str, port: int, timeout: float = 1.0) -> bool:
    """True if the host answered at all: a completed connection or a refusal."""
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except ConnectionRefusedError:
        return True
    except OSError:
        return False


def connect_ms(host: str, port: int, timeout: float = 2.0) -> Optional[float]:
    """Milliseconds to open (or be refused) a TCP connection; None on timeout."""
    t0 = time.monotonic()
    if not tcp_reachable(host, port, timeout):
        return None
    return round((time.monotonic() - t0) * 1000, 1)


def dns_ms(server: str) -> Optional[float]:
    t0 = time.monotonic()
    r = run(["/usr/bin/dig", f"@{server}", DNS_NAME, "+time=2", "+tries=1", "+short"])
    if r.returncode != 0 or not r.stdout.strip():
        return None
    return round((time.monotonic() - t0) * 1000, 1)


def default_gateway() -> str:
    r = run(["/sbin/route", "-n", "get", "default"])
    for line in r.stdout.splitlines():
        line = line.strip()
        if line.startswith("gateway:"):
            return line.split(":", 1)[1].strip()
    return ""


def wifi_block() -> str:
    r = run(["/usr/sbin/system_profiler", "SPAirPortDataType"], timeout=20)
    return current_wifi(r.stdout)


def measure(gw: str) -> Dict[str, Json]:
    sample: Dict[str, Json] = {"kind": "sample", "t": int(time.time())}
    sample["gw_ms"] = connect_ms(gw, FLINT_PORT)
    sample["public_ms"] = connect_ms(*PUBLIC[0])
    sample["dns_ms"] = dns_ms(gw)
    sample["vpn"] = vpn_interfaces(run(["/sbin/ifconfig"]).stdout)
    sample.update(wifi_fields(wifi_block()))
    return sample


def snapshot() -> str:
    parts = []
    for title, cmd in (
        ("route get default", ["/sbin/route", "-n", "get", "default"]),
        ("ipconfig getsummary en0", ["/usr/sbin/ipconfig", "getsummary", "en0"]),
        ("tunnels", ["/bin/sh", "-c", "/sbin/ifconfig | grep -E '^utun|inet '"]),
        ("scutil --dns", ["/usr/sbin/scutil", "--dns"]),
    ):
        r = run(cmd, timeout=10)
        parts.append(f"== {title}\n{(r.stdout or r.stderr)[:1500]}")
    parts.append(f"== wifi\n{wifi_block()}")
    return "\n".join(parts)


def drop_message(drop: Drop) -> Dict[str, Json]:
    return {
        "kind": "drop",
        "t": drop.end,
        "drop_id": drop.drop_id,
        "layer": drop.layer,
        "start": drop.start,
        "end": drop.end,
        "duration_s": drop.duration_s,
        "samples": drop.samples[-15:],
        "snapshot": drop.snapshot,
    }


def log(msg: str) -> None:
    print(time.strftime("%Y-%m-%d %H:%M:%S"), msg, flush=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", required=True, help="syslog hostname, e.g. anca-mba-london")
    host = ap.parse_args().host

    outbox = Outbox(SYSLOG_IP, SYSLOG_PORT, QUEUE)
    detector = Detector()
    pool = concurrent.futures.ThreadPoolExecutor(max_workers=4)
    last_dns = 0
    last_sample = 0
    next_flush = 0.0
    snap_future: "Optional[concurrent.futures.Future[str]]" = None
    sample_future: "Optional[concurrent.futures.Future[Dict[str, Json]]]" = None
    log(f"london-probe started as {host}")
    while True:
        tick = time.time()
        now = int(tick)
        gw = default_gateway()
        if gw not in FLINT_GATEWAYS:
            # Not in the London flat. A drop in progress cannot be judged here.
            if detector.active:
                detector = Detector()
            time.sleep(CHECK_EVERY)
            continue

        f_flint = pool.submit(tcp_reachable, gw, FLINT_PORT)
        f_pub = [pool.submit(tcp_reachable, h, p) for h, p in PUBLIC]
        flint = f_flint.result()
        public = any(f.result() for f in f_pub)
        dns: Optional[bool] = None
        dns_every = RECHECK_EVERY if detector.dns_first_fail is not None else DNS_EVERY
        if public and now - last_dns >= dns_every:
            last_dns = now
            dns = dns_ms(gw) is not None

        was_active = detector.active
        drop = detector.observe(Sample(t=now, flint=flint, public=public, dns=dns))
        if detector.active and not was_active:
            snap_future = pool.submit(snapshot)
            log(f"drop started: layer={detector.current.layer if detector.current else '?'}")
        if drop is not None:
            drop.snapshot = snap_future.result() if snap_future else ""
            snap_future = None
            outbox.put(syslog_line(host, drop_message(drop), time.time()))
            log(f"drop finished: {drop.drop_id} layer={drop.layer} duration={drop.duration_s}s")

        if sample_future is not None and sample_future.done():
            msg = sample_future.result()
            outbox.put(syslog_line(host, msg, float(msg["t"] or 0)))
            sample_future = None
        if sample_future is None and now - last_sample >= SAMPLE_EVERY:
            last_sample = now
            sample_future = pool.submit(measure, gw)

        if not detector.active and tick >= next_flush:
            # While the collector is unreachable, try again every 30 s only.
            next_flush = 0.0 if outbox.flush() else tick + 30

        every = RECHECK_EVERY if detector.pending else CHECK_EVERY
        time.sleep(max(0.0, every - (time.time() - tick)))


if __name__ == "__main__":
    os.umask(0o077)
    main()
