# London laptop probe

Watches Wi-Fi and internet quality from a Mac while it is on the London Flint's
network. Once a minute it sends a sample (Wi-Fi signal, noise, rate and
channel; connect times to the Flint and to 1.1.1.1; DNS time through the
Flint; VPN tunnels that are up), and one event for each drop of 30 s or more.
Lines go over TCP syslog to `alloy-syslog` in Sofia and land in Loki:

```logql
{job="syslog", host="anca-mba-london", app="london-probe"} | json
```

Runs on Anca's MacBook since 2026-12-14. The hostname must have a relabel rule
in infra `stacks/monitoring/modules/monitoring/alloy-syslog.yaml`, or the lines
are labelled `flint-london`. Design and history: infra
`docs/architecture/london-site.md`, "Monitoring".

```sh
./install.sh anca-mba-london      # runs the tests, installs the launchd agent
tail -f ~/Library/Logs/london-probe.log
```

Uninstall: `launchctl bootout gui/$(id -u)/me.viktorbarzin.london-probe` and
delete `~/Library/LaunchAgents/me.viktorbarzin.london-probe.plist`.
