import pathlib,json,subprocess,datetime
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130')
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'files':{}}
for name in ['APPLY-RESULT.json','APPLY-TIMELINE.json','LOCK-CUSTODY.json','BACKUP-RESULT.json','RESTORE-LAUNCHED.json','RESOURCE-METRICS.json','FINAL-VERIFIED.json']:
 p=W/name
 if p.exists():out['files'][name]=json.loads(p.read_text())
for name in ['APPLY-CLI.log']:
 p=W/name
 if p.exists():out['files'][name]=p.read_text()[-5000:]
cas=P('/var/lib/la-plata-it-monitor-pilot/pilot-cas-stream-update-20261130')
for name in ['RESTORE-PROGRESS.json','RESTORE-VERIFIED.json']:
 p=cas/name
 if p.exists():out['files'][name]=json.loads(p.read_text())
for name in ['RESTORE.log','BACKUP-PREPARE.log']:
 p=W/name
 if p.exists():out['files'][name]=p.read_text()[-2000:]
units=['laplata-backup-stream-production-apply-20261130.service','laplata-backup-stream-production-restore-20261130.service','laplata-backup-stream-production-prepare-20261130.service','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-backup.service','la-plata-it-monitor-pilot-guard.service']
r=subprocess.run(['/usr/bin/systemctl','show',*units,'-p','Id,ActiveState,SubState,Result,MainPID,ExecMainStatus,MemoryPeak,MemoryCurrent,MemoryMax'],capture_output=True,text=True,timeout=15)
out['units']=r.stdout
out['guard']=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())
print(json.dumps(out))
