"""Read-only production gate; no DVR requests or remote files created."""
import pathlib,json,subprocess,datetime,hashlib,base64,gzip
P=pathlib.Path; R=P('/opt/la-plata-it-monitor-pilot'); errors=[]
def run(a,timeout=40):
 r=subprocess.run(a,capture_output=True,text=True,timeout=timeout)
 if r.returncode: raise RuntimeError('read_failed:'+P(a[0]).name)
 return r.stdout.strip()
def sql(q):
 r=subprocess.run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input="BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='15s'; SET LOCAL lock_timeout='1s';\n"+q+'\nROLLBACK;',capture_output=True,text=True,timeout=30)
 if r.returncode:raise RuntimeError('readonly_sql_failed')
 return json.loads(r.stdout.strip())
deployment=json.loads((R/'deployment.json').read_text()); manifest=json.loads((R/'manifests'/ (deployment['id']+'.json')).read_text())
integrity=subprocess.run(['/usr/bin/node','-e','require(process.argv[1]).verifyDeployment()',str(R/'tools/production-6518/authorization.cjs')],capture_output=True,text=True,timeout=60).returncode==0
units={}
for suffix in ['.service','-network.service','-guard.service','-guard.timer','-backup.timer']:
 unit='la-plata-it-monitor-pilot'+suffix
 units[unit]=dict(l.split('=',1) for l in run(['/usr/bin/systemctl','show',unit,'-p','ActiveState,SubState,UnitFileState,Result']).splitlines() if '=' in l)
data=sql("""SELECT jsonb_build_object('database',current_database(),'postgres',current_setting('server_version'),
'migrations',(SELECT jsonb_agg(jsonb_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations),
'devices',(SELECT jsonb_agg(jsonb_build_object('id',d.id::text,'branch',b.number,'enabled',d.enabled,'branch_enabled',b.enabled,'lifecycle',d.lifecycle_status,'type',d.device_type,'interval',m.interval_seconds,'method',m.check_method,'recording',r.enabled,'recording_interval',r.interval_seconds,'clock',(c.device_id IS NOT NULL)) ORDER BY d.id) FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id),
'counts',jsonb_build_object('devices',(SELECT count(*) FROM devices),'channels',(SELECT count(*) FROM dvr_channels),'credentials',(SELECT count(*) FROM device_credentials),'checks',(SELECT count(*) FROM checks),'incidents',(SELECT count(*) FROM incidents)),
'connections',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()),'control',(SELECT to_jsonb(x) FROM monitoring_control x WHERE id=1));""")
guard=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())
backups=sorted(P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms'),key=lambda p:p.stat().st_mtime,reverse=True)
backup=None
if backups:
 p=backups[0]; backup={'name':p.name,'bytes':p.stat().st_size,'mtime':p.stat().st_mtime,'sha256':hashlib.file_digest(p.open('rb'),'sha256').hexdigest()}
 backup['metadataMatched']=json.loads(P(str(p)+'.json').read_text())['sha256']==backup['sha256']
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'readOnly':True,'productionModified':False,'dvrRequests':0,'deployment':deployment,'releaseSha256':hashlib.sha256('\n'.join(sorted(x['file']+':'+x['sha256'] for x in manifest['files'] if x['file'].startswith('release/'))).encode()).hexdigest(),'integrity':integrity,'units':units,'data':data,'guard':guard,'backup':backup,'restoreKeyProtected':(lambda s:s.st_uid==0 and not s.st_mode&0o077)(P('/etc/la-plata-it-monitor-pilot/admin/backup-restore.key').stat()),'versions':{'node':run(['/usr/bin/node','--version']),'kernel':run(['/usr/bin/uname','-r'])},'errors':errors}
b=gzip.compress(json.dumps(result).encode(),mtime=0); s=base64.b64encode(b).decode();print('PILOT_PRECHECK_BEGIN')
for i in range(0,len(s),50):print('PILOT_DATA='+s[i:i+50])
print('PILOT_SHA256='+hashlib.sha256(b).hexdigest());print('PILOT_PRECHECK_END',flush=True)
