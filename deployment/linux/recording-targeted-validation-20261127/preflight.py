"""Remote readonly preflight; no DVR network calls or secret export."""
import pathlib,subprocess,json,datetime,os,hashlib
P=pathlib.Path
def run(args):
 r=subprocess.run(args,capture_output=True,text=True,timeout=20)
 if r.returncode:raise RuntimeError('readonly_command_failed:'+P(args[0]).name)
 return r.stdout.strip()
assert os.getuid()==0
root=P('/opt/la-plata-it-monitor-pilot')
names=['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-network.service','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-guard.service']
units={n:dict(line.split('=',1) for line in run(['/usr/bin/systemctl','show',n,'-p','ActiveState,SubState,MainPID,User,Group,ControlGroup,CPUQuotaPerSecUSec,MemoryMax,TasksMax,ExecMainStatus']).splitlines() if '=' in line) for n in names}
pid=int(units[names[0]]['MainPID']);assert pid>0
env=dict(x.split('=',1) for x in (P('/proc')/str(pid)/'environ').read_bytes().decode().split('\0') if '=' in x)
safe_paths={k:v for k,v in env.items() if ('CONFIG' in k or 'CREDENTIAL_KEY_FILE' in k) and v.startswith('/') and len(v)<300 and '\n' not in v}
q="""BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;SET LOCAL statement_timeout='10s';SET LOCAL lock_timeout='1s';SELECT coalesce(jsonb_agg(x),'[]') FROM(SELECT d.id,b.number branch,d.manufacturer,d.model,d.firmware_version,host(d.ip_address) ip,d.port,d.protocol,d.device_type,d.adapter_key,d.lifecycle_status,d.enabled,b.enabled branch_enabled,EXISTS(SELECT 1 FROM device_credentials c WHERE c.device_id=d.id) credential_configured,t.revoked_at target_revoked,t.allow_insecure_http,t.protocol target_protocol,t.port target_port,host(t.ip_address) target_ip,r.detection->>'manufacturer' detected_manufacturer,rm.enabled recording_enabled,rm.time_basis,rm.time_basis_reference IS NOT NULL time_reference_present FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_manual_isapi_targets t ON t.device_id=d.id LEFT JOIN device_registrations r ON r.device_id=d.id LEFT JOIN device_recording_monitoring rm ON rm.device_id=d.id WHERE b.number IN(8,9,65) AND d.lifecycle_status='active' ORDER BY b.number)x;ROLLBACK;"""
rows=json.loads(subprocess.check_output(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input=q,text=True,timeout=20).strip())
status=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())
tables=json.loads(run(['/usr/sbin/nft','-j','list','tables']))['nftables']
pilot_tables=[x['table'] for x in tables if 'table'in x and ('laplata'in x['table']['name'].replace('_','').replace('-','') or 'monitor'in x['table']['name'])]
dirs={str(d):[p.name for p in d.iterdir()][:30] for d in [root,root/'profile',root/'tooling',P('/etc/la-plata-it-monitor-pilot')] if d.is_dir()}
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'readonly':True,'dvrRequests':0,'deployment':json.loads((root/'deployment.json').read_text()),'units':units,'guardian':{k:status.get(k) for k in ['ok','at','reasons','warnings']},'runtimeEnvironmentNames':sorted(env),'configPaths':safe_paths,'directories':dirs,'pilotNftTables':pilot_tables,'devices':rows,'node':run(['/usr/bin/node','--version'])}
print('PREFLIGHT_JSON='+json.dumps(result,separators=(',',':')),flush=True)
