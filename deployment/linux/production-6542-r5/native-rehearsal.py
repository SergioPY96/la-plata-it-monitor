#!/usr/bin/python3
import pathlib,os,stat,json,hashlib,subprocess,pwd,time,secrets,shutil,sys,datetime
P=pathlib.Path;R=P('/opt/la-plata-it-monitor-pilot');W=P('/var/lib/la-plata-it-monitor-pilot/production-6542-r5');HOME=W.parent;PG='/usr/lib/postgresql/16/bin/'
ENV={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'}
def need(ok,msg):
 if not ok:raise RuntimeError(msg)
def run(args,timeout=180,check=True):
 r=subprocess.run([str(a) for a in args],text=True,capture_output=True,timeout=timeout,env=ENV)
 if check:need(r.returncode==0,'rehearsal_command_failed:'+P(args[0]).name)
 return r
def sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def write(p,s,mode=0o600):
 with p.open('x') as f:f.write(s);os.fchmod(f.fileno(),mode)
def main():
 need(os.getuid()==0 and len(sys.argv)==3 and sys.argv[1]=='--run','explicit_rehearsal_required')
 stage=P(sys.argv[2]);before=json.loads((W/'BEFORE.json').read_text())
 need(sha(stage/'MANIFEST.json')==before['packageManifestSha256'],'payload_changed')
 run(['/usr/bin/node',stage/'updater.cjs','preflight'])
 initial=json.loads((R/'deployment.json').read_text());need(initial==before['deployment'],'installed_revision_changed')
 tag=secrets.token_hex(6);base=HOME/('rehearsal-6542-'+tag);need(not base.exists(),'path_collision');base.mkdir(mode=0o755)
 clone=base/'root';clone.mkdir(mode=0o755);(clone/'releases').mkdir(mode=0o755);(clone/'manifests').mkdir(mode=0o755)
 shutil.copytree(R/'releases'/initial['id'],clone/'releases'/initial['id']);shutil.copytree(R/'tools',clone/'tools')
 shutil.copy2(R/'manifests'/(initial['id']+'.json'),clone/'manifests'/(initial['id']+'.json'))
 write(clone/'deployment.json',json.dumps(initial));os.symlink('releases/'+initial['id'],clone/'current')
 write(base/'initial-deployment.json',json.dumps(initial));work=base/'work';work.mkdir(mode=0o700)
 pgUser=pwd.getpwnam('postgres');runtime=pwd.getpwnam('laplata-monitor')
 for name in ['data','socket']:(base/name).mkdir(mode=0o700);os.chown(base/name,pgUser.pw_uid,pgUser.pw_gid)
 shutil.copy2(W/'rehearsal-driver-v2.cjs',base/'driver.cjs');(base/'driver.cjs').chmod(0o600)
 write(base/'gate.cjs',"const fs=require('fs');try{require('/opt/la-plata-it-monitor-pilot/tools/production-6518/profile/guard.cjs').release();require('/opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs').verifyDeployment();fs.appendFileSync('"+str(base/ 'guard-events.jsonl')+"',JSON.stringify({ok:true})+'\\n');}catch(e){fs.appendFileSync('"+str(base/'guard-events.jsonl')+"',JSON.stringify({ok:false,error:e.message})+'\\n');process.exitCode=1;}\n",0o644)
 write(base/'entry.mjs',"import fs from 'node:fs';import https from 'node:https';import {createRequire} from 'node:module';import {createApp} from '/opt/la-plata-it-monitor-pilot/current/backend/src/app.js';const require=createRequire('/opt/la-plata-it-monitor-pilot/current/package.json'),pg=require('pg');const pool=new pg.Pool({host:'127.0.0.1',port:5432,database:'laplata_monitor_pilot',user:'lp_monitor_pilot_runtime',password:'FICTITIOUS_REHEARSAL_ONLY',ssl:false,max:4});const server=https.createServer({key:fs.readFileSync('"+str(base/'key.pem')+"'),cert:fs.readFileSync('"+str(base/'cert.pem')+"')},createApp({database:pool}));server.listen(19443,'127.0.0.1');process.on('SIGTERM',()=>server.close(async()=>{await pool.end();process.exit(0)}));\n",0o644)
 run(['/usr/bin/openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-keyout',base/'key.pem','-out',base/'cert.pem'])
 (base/'cert.pem').chmod(0o644);(base/'key.pem').chmod(0o640);os.chown(base/'key.pem',0,runtime.pw_gid)
 unit='laplata-r5-rehearsal-'+tag;pgUnit=unit+'-pg';driverUnit=unit+'-driver';unitFiles=[];started=False;result=None
 caps=['--property=CPUQuota=25%','--property=MemoryMax=384M','--property=MemorySwapMax=0','--property=TasksMax=128','--property=NoNewPrivileges=yes','--property=PrivateNetwork=yes','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=ReadWritePaths='+str(base),'--property=IOReadBandwidthMax=/dev/block/8:0 10000000','--property=IOWriteBandwidthMax=/dev/block/8:0 5000000','--property=RuntimeMaxSec=600']
 common='\nPrivateNetwork=yes\nNoNewPrivileges=yes\nProtectSystem=strict\nProtectHome=yes\nCPUQuota=25%\nMemoryMax=384M\nMemorySwapMax=0\nTasksMax=96\nIOReadBandwidthMax=/dev/block/8:0 10000000\nIOWriteBandwidthMax=/dev/block/8:0 5000000\nBindReadOnlyPaths='+str(clone)+':'+str(R)+'\nReadWritePaths='+str(base)+'\nInaccessiblePaths=/etc/la-plata-it-monitor-pilot /var/lib/postgresql /var/backups/la-plata-it-monitor-pilot\n'
 try:
  run(['/usr/bin/systemd-run','--quiet','--collect','--wait','--pipe','--unit='+unit+'-init','--property=User=postgres','--property=Group=postgres',*caps,PG+'initdb','-D',base/'data','-U','postgres','--auth-local=trust','--auth-host=trust','--no-locale','--encoding=UTF8'])
  run(['/usr/bin/systemd-run','--quiet','--collect','--unit='+pgUnit,'--property=User=postgres','--property=Group=postgres',*caps,PG+'postgres','-D',base/'data','-k',base/'socket','-h','127.0.0.1','-p','5432','-c','shared_buffers=16MB','-c','max_connections=24','-c','timezone=UTC']);started=True
  for _ in range(100):
   if run([PG+'pg_isready','-h',base/'socket','-U','postgres'],check=False).returncode==0:break
   time.sleep(.2)
  run([PG+'psql','-X','-At','-v','ON_ERROR_STOP=1','-h',base/'socket','-U','postgres','-d','postgres','-c',"CREATE ROLE lp_monitor_pilot_owner NOLOGIN; CREATE ROLE lp_monitor_pilot_runtime LOGIN; CREATE ROLE lp_monitor_pilot_backup NOLOGIN;"])
  run([PG+'createdb','-h',base/'socket','-U','postgres','laplata_monitor_pilot'])
  units={unit+'-guard.service':'[Unit]\nDescription=Isolated La Plata release-integrity gate\n[Service]\nType=oneshot\nRemainAfterExit=yes\nUser=root\nExecStart=/usr/bin/node '+str(base/'gate.cjs')+common,
   unit+'.service':'[Unit]\nDescription=Isolated La Plata HTTPS rehearsal\nRequires='+unit+'-guard.service '+pgUnit+'.service\nAfter='+unit+'-guard.service '+pgUnit+'.service\nJoinsNamespaceOf='+pgUnit+'.service\n[Service]\nType=exec\nUser=laplata-monitor\nGroup=laplata-monitor\nEnvironment=NODE_ENV=test\nExecStart=/usr/bin/node '+str(base/'entry.mjs')+'\nTimeoutStopSec=20\nRestart=no\n'+common}
  for name,content in units.items():
   file=P('/run/systemd/system')/name;need(not file.exists(),'runtime_unit_collision');write(file,content,0o644);unitFiles.append((file,sha(file)))
  run(['/usr/bin/systemctl','daemon-reload'])
  props=[*caps,'--property=User=root','--property=Group=root','--property=JoinsNamespaceOf='+pgUnit+'.service','--property=BindPaths='+str(clone)+':'+str(R)+' '+str(work)+':'+str(W)+' '+str(base/'socket')+':/run/postgresql','--property=ReadWritePaths='+str(base)+' '+str(R)+' '+str(W),'--property=InaccessiblePaths=/etc/la-plata-it-monitor-pilot /var/lib/postgresql /var/backups/la-plata-it-monitor-pilot']
  r=run(['/usr/bin/systemd-run','--quiet','--wait','--pipe','--collect','--unit='+driverUnit,*props,'/usr/bin/node',base/'driver.cjs',base,stage,unit],timeout=480,check=False)
  log=W/'REHEARSAL.log';log.write_text(r.stdout+r.stderr);log.chmod(0o600)
  need(r.returncode==0,'native_rehearsal_failed;inspect_root_log')
  result=json.loads(r.stdout.strip().splitlines()[-1]);need(result['passed'] and result['guardianVerified'] and result['rollbackVerified'],'rehearsal_incomplete')
 finally:
  run(['/usr/bin/systemctl','stop',unit+'.service',unit+'-guard.service',driverUnit+'.service'],check=False)
  if started:run(['/usr/bin/systemctl','stop',pgUnit+'.service'])
  need(not (base/'data/postmaster.pid').exists(),'rehearsal_pg_not_stopped')
  for file,digest in unitFiles:
   need(file.parent==P('/run/systemd/system') and file.name.startswith(unit) and sha(file)==digest,'runtime_unit_cleanup_scope');file.unlink()
  run(['/usr/bin/systemctl','daemon-reload']);run(['/usr/bin/systemctl','reset-failed',unit+'.service',unit+'-guard.service'],check=False)
  need(base.parent==HOME and base.name=='rehearsal-6542-'+tag and base.resolve()==base and not base.is_symlink(),'directory_cleanup_scope');shutil.rmtree(base)
 run(['/usr/bin/node',stage/'updater.cjs','preflight'])
 guard=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text());need(guard['ok'],'production_guard_not_ok')
 result.update(at=datetime.datetime.now(datetime.timezone.utc).isoformat(),packageManifestSha256=before['packageManifestSha256'],productionHostGuardianOk=True,temporaryResourcesRemoved=True)
 proof=W/'NATIVE-VERIFIED.json';need(not proof.exists(),'native_receipt_already_exists');write(proof,json.dumps(result,indent=2)+'\n')
 print(json.dumps(result),flush=True)
if __name__=='__main__':
 try:main()
 except Exception as e:print('Ensayo de actualizador no acreditado: '+str(e),file=sys.stderr);sys.exit(1)
