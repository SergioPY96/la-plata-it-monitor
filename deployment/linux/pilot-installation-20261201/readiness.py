"""Read only the observer's existing metrics since verified service recovery."""
import pathlib,subprocess,json,os,datetime
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201');O='/opt/la-plata-it-monitor-pilot/observer-0103'
start=(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(minutes=5)).isoformat() if globals().get('RECENT_FIVE_MINUTES',False) else json.loads((W/'APPLY-RESULT.json').read_text())['at']
code="process.stdout.write(require(process.argv[1]).query(Date.parse(process.argv[2]),Date.now()))"
r=subprocess.run(['/usr/bin/node','-e',code,O+'/ops.cjs',start],capture_output=True,text=True,timeout=15);assert r.returncode==0
q=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=r.stdout,capture_output=True,text=True,timeout=20,env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PGSERVICEFILE':'/etc/la-plata-it-monitor-pilot/admin/pg_service.conf','PGSERVICE':'lp_monitor_pilot_backup'})
assert q.returncode==0,'readonly_readiness_query_failed';raw=json.loads(q.stdout)
assert raw['identity']['role']=='lp_monitor_pilot_backup' and raw['identity']['readonly']=='on' and not raw['identity']['superuser']
values=subprocess.run(['systemctl','show','la-plata-it-monitor-pilot.service','la-plata-monitor-pilot-0103-observer.service','-p','Id,ActiveState,MemoryCurrent,MemoryMax,CPUQuotaPerSecUSec,TasksMax,IOReadBandwidthMax,IOWriteBandwidthMax'],capture_output=True,text=True,timeout=15)
v={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'windowStart':start,'readOnly':True,'metrics':{k:x for k,x in raw.items() if k not in ['configuration','devices']},'devices':raw['devices'],'unitLimits':values.stdout,'classification':'post-installation snapshot; not a completed 24-hour pilot'}
name='READINESS-RECENT-'+str(globals().get('SAMPLE',1))+'.json' if globals().get('RECENT_FIVE_MINUTES',False) else 'READINESS.json'
p=W/name;p.write_text(json.dumps(v,indent=2));os.chmod(p,0o600);print(json.dumps(v))
