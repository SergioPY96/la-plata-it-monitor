"""Read-only SQL, system state and candidate tests in memory. No deployment/observer runner."""
import base64,gzip,json,subprocess,pathlib,hashlib,time,datetime,platform,os
payload=json.loads(gzip.decompress(base64.b64decode('__PAYLOAD_BASE64__')))
P=pathlib.Path
env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','PGSERVICEFILE':'/etc/la-plata-it-monitor-pilot/admin/pg_service.conf','PGSERVICE':'lp_monitor_pilot_backup','PYTHONDONTWRITEBYTECODE':'1'}
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'readOnly':True,'sourceHashes':payload['sourceHashes'],'kernel':platform.release(),'osRelease':P('/etc/os-release').read_text()}
def command(args,timeout=15):
 r=subprocess.run(args,capture_output=True,text=True,timeout=timeout,env=env)
 return {'status':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
def snapshot():
 paths=['/var/lib/la-plata-it-monitor-pilot/observer-0103/STATE.json','/etc/la-plata-it-monitor-pilot/observer-0103/PLAN.json','/opt/la-plata-it-monitor-pilot/observer-0103/INTEGRITY.json','/opt/la-plata-it-monitor-pilot/deployment.json']
 result={'hashes':{p:hashlib.sha256(P(p).read_bytes()).hexdigest() for p in paths}}
 result['units']=command(['systemctl','show','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer','la-plata-monitor-pilot-0103-observer.timer','postgresql.service','-p','Id,ActiveState,SubState,MainPID,NRestarts,ExecMainStatus,UnitFileState'])
 result['guardian']=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())
 return result
def sql(text):
 begin=time.monotonic();r=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=text,capture_output=True,text=True,timeout=35,env=env)
 result={'status':r.returncode,'elapsedMs':(time.monotonic()-begin)*1000}
 if r.returncode:result['error']=r.stderr[-1600:]
 else:
  result['data']=[];remaining=r.stdout.strip();decoder=json.JSONDecoder()
  while remaining:
   value,end=decoder.raw_decode(remaining);result['data'].append(value);remaining=remaining[end:].lstrip()
 return result
out['before']=snapshot()
header="BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='1s'; SET LOCAL max_parallel_workers_per_gather=0;"
identity="SELECT json_build_object('version',current_setting('server_version'),'database',current_database(),'role',current_user,'readonly',current_setting('transaction_read_only'),'superuser',(SELECT rolsuper FROM pg_roles WHERE rolname=current_user),'intervals',(SELECT json_agg(x) FROM(SELECT m.device_id::text,d.enabled,m.interval_seconds,m.check_method FROM device_monitoring m JOIN devices d ON d.id=m.device_id WHERE m.device_id IN(5,11) ORDER BY m.device_id)x));"
out['databaseBefore']=sql(header+identity+'ROLLBACK;')
if out['databaseBefore']['status']!=0:
 print(json.dumps(out));raise SystemExit(1)
identity_data=out['databaseBefore']['data'][0]
assert identity_data['version'].startswith('16.') and identity_data['readonly']=='on' and identity_data['superuser'] is False and identity_data['role']=='lp_monitor_pilot_backup'
def select_part(q):return q[q.index(' WITH bounds'):q.rindex(' ROLLBACK;')]
out['historicalQueries']=[]
for q in payload['queries']:
 # Same repeatable-read snapshot for old and new queries; both are SELECT only.
 r=sql(header+select_part(q['original'])+select_part(q['candidate'])+'ROLLBACK;')
 r['cutoff']=q['cutoff'];out['historicalQueries'].append(r)
 if r['status']!=0:break
last_query=payload['queries'][-1]['candidate']
out['queryPlan']=sql(header+'EXPLAIN (FORMAT JSON, COSTS true) '+select_part(last_query).strip()+'ROLLBACK;')
# Native Node regression tests compile only in-memory sources. All mutating and network
# entry points are denied in this process; restoration adapters are synthetic maps.
bootstrap=r"""
const fs=require('node:fs'),Module=require('node:module'),path=require('node:path'),crypto=require('node:crypto');
const p=JSON.parse(fs.readFileSync(0,'utf8')),cache=new Map();
const denied=()=>{throw Error('read_only_native_test_denied');};
for(const name of ['writeFileSync','appendFileSync','renameSync','mkdirSync','rmdirSync','unlinkSync','rmSync','openSync','writeSync','truncateSync','chmodSync','chownSync','symlinkSync','copyFileSync'])fs[name]=denied;
require('node:https').request=denied;require('node:https').get=denied;require('node:http').request=denied;require('node:http').get=denied;
require('node:net').connect=denied;require('node:net').createConnection=denied;
const builtins=new Set(['node:fs','node:path','node:assert/strict','node:test','node:crypto','node:https']);
function load(file){if(cache.has(file))return cache.get(file).exports;const text=p.modules[file];if(typeof text!=='string')throw Error('unlisted_virtual_module:'+file);
 if(file.endsWith('.json')){const m={exports:JSON.parse(text)};cache.set(file,m);return m.exports;}
 const m=new Module(file,module);cache.set(file,m);m.filename=file;m.paths=[];
 m.require=name=>{if(builtins.has(name))return require(name);if(!name.startsWith('.'))throw Error('unlisted_native_dependency');let f=path.posix.resolve(path.posix.dirname(file),name);if(!path.posix.extname(f))f+='.js';return load(f);};m._compile(text,file);return m.exports;}
console.log('# NATIVE_ENV '+JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,sourceCount:Object.keys(p.modules).length}));
for(const f of p.tests)load(f);
"""
out['nativeNode']=command(['/usr/bin/node','--version'])
r=subprocess.run(['/usr/bin/node','-e',bootstrap],input=json.dumps(payload),capture_output=True,text=True,timeout=40,env=env)
out['nativeTests']={'status':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
out['after']=snapshot();out['databaseAfter']=sql(header+identity+'ROLLBACK;')
out['finishedAt']=datetime.datetime.now(datetime.timezone.utc).isoformat()
print(json.dumps(out))
