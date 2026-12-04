"""Read-only continuity and scheduled backup metadata after unattended completion."""
import pathlib,json,subprocess,datetime,hashlib
P=pathlib.Path;UNIT='la-plata-it-monitor-pilot'
def run(a,t=40):
 r=subprocess.run(a,capture_output=True,text=True,timeout=t)
 assert r.returncode==0,'continuity_read_failed:'+P(a[0]).name
 return r.stdout
units=run(['systemctl','show',UNIT+'.service',UNIT+'-backup.service','laplata-backup-stream-production-metrics-20261130.service','postgresql@16-main.service','nginx.service','-p','Id,LoadState,ActiveState,SubState,Result,MainPID,NRestarts,ExecMainStartTimestamp,ExecMainExitTimestamp,MemoryPeak,MemoryMax,CPUQuotaPerSecUSec'])
records=[]
for text in run(['journalctl','--no-pager','--since=2026-11-30 20:00:00 UTC','-u',UNIT+'.service','-u',UNIT+'-guard.service','-u',UNIT+'-backup.service','-u','laplata-backup-stream-production-metrics-20261130.service','_PID=1','-o','json','-n','120']).splitlines():
 try:
  row=json.loads(text);records.append({k:row.get(k) for k in ['__REALTIME_TIMESTAMP','MESSAGE','UNIT','_BOOT_ID']})
 except ValueError:pass
backups=[]
for p in sorted(P('/var/backups/'+UNIT).glob('*.dump.cms'),key=lambda p:p.stat().st_mtime,reverse=True)[:2]:
 with p.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
 meta=json.loads(P(str(p)+'.json').read_text())
 backups.append({'name':p.name,'bytes':p.stat().st_size,'mtimeUtc':datetime.datetime.fromtimestamp(p.stat().st_mtime,datetime.timezone.utc).isoformat(),'sha256':sha,'metadataMatched':meta['sha256']==sha})
print(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'readOnly':True,'units':units,'managerJournal':records,'backupFiles':backups,'uptimeSeconds':float(P('/proc/uptime').read_text().split()[0]),'bootId':P('/proc/sys/kernel/random/boot_id').read_text().strip(),'health':json.loads(run(['/usr/bin/node','/opt/'+UNIT+'/tools/production-6518/health.cjs']))}))
