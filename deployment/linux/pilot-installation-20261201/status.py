import pathlib,json,subprocess,datetime
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201')
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'files':{}}
for n in ['PREFLIGHT.json','FRESH-BACKUP.json','APPLY-RESULT.json','APPLY-TIMELINE.json','OBSERVER-INSTALL.json','POSTCHECK.json','API-CHECK.json','READINESS.json','READINESS-RECENT-1.json','READINESS-RECENT-2.json','READINESS-RECENT-3.json','RESOURCE-WARMUP.json']:
 p=W/n
 if p.exists():out['files'][n]=json.loads(p.read_text())
for n in ['APPLY.log','OBSERVER-INSTALL.log']:
 p=W/n
 if p.exists():out['files'][n]=p.read_text()[-3000:]
out['guard']=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())
r=subprocess.run(['systemctl','show','laplata-pilot-cas-install-20261201.service','la-plata-it-monitor-pilot.service','la-plata-monitor-pilot-0103-observer.timer','-p','Id,ActiveState,SubState,Result,MainPID,ExecMainStatus,MemoryPeak,UnitFileState'],capture_output=True,text=True,timeout=15)
out['units']=r.stdout;print(json.dumps(out))
