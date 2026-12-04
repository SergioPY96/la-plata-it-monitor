"""Bounded cgroup metrics only, no command lines or user data."""
import pathlib,json,time,os
root=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130');out={}
while not (root/'STOP-METRICS').exists():
 for f in pathlib.Path('/sys/fs/cgroup').rglob('memory.current'):
  n=f.parent.name
  if not (n=='la-plata-it-monitor-pilot-backup.service' or n.startswith('laplata-019020-restore-') or n.startswith('laplata-backup-stream-production-')):continue
  try:
   r=out.setdefault(n,{'memoryPeakObserved':0,'oomKillObserved':0,'oomObserved':0,'samples':0})
   v={x:(f.parent/x).read_text().strip() for x in ['memory.current','memory.peak','memory.max','memory.events','cpu.stat']}
   e=dict(line.split() for line in v['memory.events'].splitlines())
   r.update(memoryPeakObserved=max(r['memoryPeakObserved'],int(v['memory.peak'])),memoryMax=v['memory.max'],oomKillObserved=max(r['oomKillObserved'],int(e.get('oom_kill',0))),oomObserved=max(r['oomObserved'],int(e.get('oom',0))),samples=r['samples']+1,cpuStat=v['cpu.stat'])
  except (FileNotFoundError,ProcessLookupError):pass
 tmp=root/'RESOURCE-METRICS.next';tmp.write_text(json.dumps({'units':out,'intervalSeconds':0.5,'scope':'maximum_kernel_peak_observed_while_cgroup_exists'},indent=2));os.chmod(tmp,0o600);os.replace(tmp,root/'RESOURCE-METRICS.json');time.sleep(.5)
