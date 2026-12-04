// Rehearse the corrected installer from a new 020 child, preserving the failed r6 disk.
const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto'),stage=path.resolve(__dirname,'..'),lab=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/updater019020-authrelease'),c=JSON.parse(fs.readFileSync(lab+'/runtime.json')),pki=JSON.parse(fs.readFileSync(stage+'/NATIVE-LAB.json'));
if(c.sshPort!==22442||c.networkRestricted!==true)throw Error('ISOLATED_QEMU_REQUIRED');process.kill(c.pid,0);
const opts=['-i',lab+'/lab-key','-o','BatchMode=yes','-o','ConnectTimeout=5','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+lab+'/known_hosts'],host='lab@127.0.0.1';
function ssh(command,input){const r=cp.spawnSync('ssh',['-p','22442',...opts,host,command],{input,encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:1048576});if(r.status!==0)throw Error('R7_SSH_FAILED:'+String(r.stderr).slice(0,200));return r.stdout;}
function scp(src,dest){const r=cp.spawnSync('scp',['-P','22442',...opts,src,host+':'+dest],{encoding:'utf8',windowsHide:true,timeout:60000});if(r.status!==0)throw Error('R7_TRANSFER_FAILED');}
async function main(){let ready=false;for(let i=0;i<120;i++){try{ssh('test $(hostname) = monitor-phase11-lab && test $(cat /sys/class/dmi/id/sys_vendor) = QEMU');ready=true;break;}catch{await new Promise(r=>setTimeout(r,1000));}}if(!ready)throw Error('R7_GUEST_UNAVAILABLE');
 ssh('mkdir /home/lab/auth-release-input /home/lab/auth-release-secrets && mkdir -p /home/lab/auth-release-input/development/auth-release-20261204/linux && chmod 700 /home/lab/auth-release-secrets');
 scp(stage+'/la-plata-auth-020-021-lab-r11.tar','/home/lab/public-r6.tar');scp(pki.directory+'/replay-fixture.tar','/home/lab/replay-fixture.tar');
 for(const n of ['client-admission.mjs','stored-data-permission.mjs','update.cjs','migrate-worker.mjs','provision-cli.cjs','rehearsal.cjs','post-restore.cjs','provision-pty.py','preserve-migration.py','negative-tests.cjs'])scp(__dirname+'/'+n,'/home/lab/auth-release-input/development/auth-release-20261204/linux/'+n);
 for(const n of ['server-cert.pem','server-key.pem','tls-cert.pem'])scp(pki.directory+'/'+n,'/home/lab/auth-release-secrets/'+n);
 const replay=JSON.parse(fs.readFileSync(stage+'/REPLAY-CIPHERTEXT-TRANSFER.json'));
 const script=String.raw`import os,pathlib,json,hashlib,tarfile,shutil,socket
assert os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab'
assert pathlib.Path('/sys/class/dmi/id/sys_vendor').read_text().strip()=='QEMU'
root=pathlib.Path('/opt/la-plata-it-monitor-pilot');base=root/'candidates'/'auth-release-r1';w=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal')
assert json.loads((root/'deployment.json').read_text())['id']=='20261130T192833Z-01722a3e'
assert not base.exists() and not w.exists()
def hash(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
assert hash(pathlib.Path('/home/lab/public-r6.tar'))=='9845b191d383433649c31d33f8012ec9a99b1131f2e7ad8eed5ed50ae2ec65e2'
assert hash(pathlib.Path('/home/lab/replay-fixture.tar'))=='REPLAY_HASH'
base.mkdir(parents=True,mode=0o755);w.mkdir(mode=0o700)
with tarfile.open('/home/lab/public-r6.tar') as t:
 for m in t.getmembers():
  assert m.isfile() and not m.name.startswith('/') and '..' not in pathlib.PurePosixPath(m.name).parts
  p=base/m.name;p.parent.mkdir(parents=True,exist_ok=True,mode=0o755)
  with t.extractfile(m) as src,p.open('xb') as dst:shutil.copyfileobj(src,dst,65536)
  p.chmod(0o644)
manifest=json.loads((base/'MANIFEST.json').read_text())
for r in manifest['files']:assert hash(base/r['file'])==r['sha256']
with tarfile.open('/home/lab/replay-fixture.tar') as t:
 for m in t.getmembers():
  assert m.isfile() and not m.name.startswith('/') and '..' not in pathlib.PurePosixPath(m.name).parts
  name=m.name
  if name.startswith('var/backups/la-plata-it-monitor-pilot/'):
   assert pathlib.PurePosixPath(name).name.endswith(('.dump.cms','.dump.cms.json'));p=pathlib.Path('/')/name
  elif name.startswith('etc/la-plata-it-monitor-pilot/private/'):
   assert pathlib.PurePosixPath(name).name in ['persistent-auth.json','persistent-wrap.key','persistent-client-ca.pem','recovery-recipient.pem'];p=pathlib.Path('/')/name
  elif name.startswith(str(w).lstrip('/')+'/'):
   rel=pathlib.PurePosixPath(name).relative_to(str(w).lstrip('/'))
   p=w/rel if str(rel) in ['PRE-RESTORE.json','BACKUP-20.json','pre20/RESTORE-VERIFIED.json','pre20/BEFORE.json'] else w/'reused-r6'/rel
  else:raise RuntimeError('unexpected_replay_member')
  p.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
  assert not p.exists()
  with t.extractfile(m) as src,p.open('xb') as dst:shutil.copyfileobj(src,dst,65536)
  p.chmod(0o600)
group=pathlib.Path('/etc/la-plata-it-monitor-pilot/private/server-key.pem').stat().st_gid
for n in ['persistent-auth.json','persistent-wrap.key','persistent-client-ca.pem','recovery-recipient.pem']:
 p=pathlib.Path('/etc/la-plata-it-monitor-pilot/private')/n;os.chown(p,0,group);p.chmod(0o640)
assert hash(base/'MANIFEST.json')=='49f8ec6c67a41f6b09b5aa4e33225dfa15808acd25a78ec5195303ea8a423d79'
(w/'PACKAGE.json').write_text(json.dumps({'manifestSha256':hash(base/'MANIFEST.json'),'sourceDeploymentId':manifest['baselineDeployment']['id'],'productionApproved':False})+'\n');(w/'PACKAGE.json').chmod(0o600)
print(json.dumps({'prepared':True,'version':manifest['version'],'manifestSha256':hash(base/'MANIFEST.json'),'reusedFullRestore':json.loads((w/'PRE-RESTORE.json').read_text())['rows'],'productionModified':False}))
`.replace('REPLAY_HASH',replay.sha256);
 const result=ssh('sudo python3 -',script);fs.writeFileSync(stage+'/CLI-PREPARED.json',result);console.log(result);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
