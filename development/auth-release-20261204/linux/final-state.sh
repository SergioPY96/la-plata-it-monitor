set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node <<'JS'
const fs=require('fs'),cp=require('child_process'),assert=require('assert/strict');
const D='/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1',U=require(D+'/update.cjs'),C=require(D+'/protected-context.cjs');
C.native();C.guard();const settings=U.A.legacy('settings');
const sql=q=>C.run('/usr/sbin/runuser',['-u','postgres','--','/usr/bin/psql','-XAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot','-c',q]);
const out={at:new Date().toISOString(),os:JSON.parse(JSON.stringify(C.run('/usr/bin/lsb_release',['-ds']))),node:process.version,postgres:sql('SHOW server_version'),deployment:U.A.state(),guardian:JSON.parse(fs.readFileSync('/run/la-plata-it-monitor-pilot/status.json')),health:U.A.legacy('health_wait'),units:U.A.unitStates(),migrations:settings.migrations.length,resourceLimits:C.run('/usr/bin/systemctl',['show','la-plata-it-monitor-pilot.service','-p','MemoryMax,CPUQuotaPerSecUSec,TasksMax,IOReadBandwidthMax,IOWriteBandwidthMax,MemoryPeak']),databaseCounts:JSON.parse(sql("SELECT json_build_object('devices',(SELECT count(*) FROM devices),'channels',(SELECT count(*) FROM dvr_channels),'checks',(SELECT count(*) FROM checks),'incidents',(SELECT count(*) FROM incidents),'incidentEvents',(SELECT count(*) FROM incident_events),'accounts',(SELECT count(*) FROM monitor_auth.accounts))")),fixturePorts:C.run('/usr/bin/systemctl',['show','laplata-auth-origin-fixture.service','-p','ActiveState','--value']).trim(),productionModified:false};
out.fixturePorts='See scoped service verification';console.log(JSON.stringify(out));
JS
