set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(id -u)" = 0
result=/var/lib/la-plata-it-monitor-pilot/guardian-validation-results
group=/sys/fs/cgroup/laplatamonitor.slice/laplatamonitor-pilot.slice/la-plata-it-monitor-pilot-guard.service
systemctl start --no-block la-plata-it-monitor-pilot-guard.service
for attempt in $(seq 1 50); do test -e "$group/cpu.max" && break; sleep .1; done
for key in cpu.max memory.high memory.max memory.swap.max pids.max io.max; do printf '%s=' "$key"; cat "$group/$key"; done > "$result/guard-effective.txt"
guardPid=$(systemctl show la-plata-it-monitor-pilot-guard.service -p MainPID --value)
test "$guardPid" -gt 0
rg '^(Uid|Gid|Groups|CapEff|CapBnd|NoNewPrivs):' "/proc/$guardPid/status" > "$result/guard-process-security.txt" || /usr/bin/grep -E '^(Uid|Gid|Groups|CapEff|CapBnd|NoNewPrivs):' "/proc/$guardPid/status" > "$result/guard-process-security.txt"
systemctl show la-plata-it-monitor-pilot-guard.service -p SupplementaryGroups -p CapabilityBoundingSet -p NoNewPrivileges -p TimeoutStartUSec -p Requires -p After > "$result/guard-policy.txt"
systemctl start la-plata-it-monitor-pilot-guard.service
journalctl -b -u postgresql@16-main.service -u la-plata-it-monitor-pilot-guard.service -u la-plata-it-monitor-pilot.service --no-pager > "$result/boot-order-current.txt"
journalctl --namespace=la-plata-it-monitor-pilot --no-pager > "$result/guardian-full.log"
cp /run/la-plata-it-monitor-pilot/status.json "$result/guard-final.json"
test ! -e /etc/systemd/system/la-plata-it-monitor-pilot-guard.service.d/90-lab-trace.conf
test ! -e /etc/systemd/system/la-plata-it-monitor-pilot.service.d/90-lab-trace.conf
{ . /etc/os-release; printf 'OS=%s %s\n' "$ID" "$VERSION_ID"; node --version; psql --version; systemd --version | head -1; uname -r; } > "$result/environment.txt"
tar -czf /home/lab/guardian-evidence.tar.gz -C /var/lib/la-plata-it-monitor-pilot updater-native-results guardian-validation-results monitoring-update-019-020 monitoring-update-019-020.completed-first-native
chmod 644 /home/lab/guardian-evidence.tar.gz
echo SAFE_EVIDENCE_COLLECTED
