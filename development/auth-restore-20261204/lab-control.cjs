const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto'),root=path.resolve(__dirname,'../..'),lab=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/updater019020-authdr'),cfg=JSON.parse(fs.readFileSync(lab+'/runtime.json'));
if(cfg.sshPort!==22445||cfg.networkRestricted!==true)throw Error('FIXED_ISOLATED_LAB_REQUIRED');process.kill(cfg.pid,0);
const opts=['-i',lab+'/lab-key','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+lab+'/known_hosts'],host='lab@127.0.0.1';
function ssh(command,input,timeout=60000){const r=cp.spawnSync('ssh',['-p','22445',...opts,host,command],{input,encoding:Buffer.isBuffer(input)?undefined:'utf8',timeout,windowsHide:true,maxBuffer:1048576});if(r.status!==0)throw Error('LAB_SSH_FAILED:'+String(r.stderr).slice(0,600));return r.stdout;}
const pre="test $(hostname) = monitor-phase11-lab && test $(cat /sys/class/dmi/id/sys_vendor) = QEMU && ";
if(process.argv[2]==='transfer'){
 const names=['package.json','backend/src/inventory/admin.js','database/migrations','development/auth-production-20261204/backend','development/auth-production-20261204/sql','development/auth-production-20261204/MIGRATION-POLICY.json','development/auth-restore-20261204'];
 const file=lab+'/auth-dr-public.tar',t=cp.spawnSync('tar',['-cf',file,...names],{cwd:root,windowsHide:true,encoding:'utf8',timeout:60000});if(t.status!==0)throw Error('PUBLIC_TAR_FAILED');const bytes=fs.readFileSync(file),sha=crypto.createHash('sha256').update(bytes).digest('hex');
 ssh(pre+"cat > /home/lab/auth-dr-public.tar",bytes);
 const program=String.raw`import pathlib,os,socket,hashlib,tarfile,shutil,json
assert os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab' and pathlib.Path('/sys/class/dmi/id/sys_vendor').read_text().strip()=='QEMU'
archive=pathlib.Path('/home/lab/auth-dr-public.tar');assert hashlib.file_digest(archive.open('rb'),'sha256').hexdigest()=='HASH'
dest=pathlib.Path('/opt/laplata-auth-dr-lab');assert not dest.exists();dest.mkdir(mode=0o755)
with tarfile.open(archive) as t:
 for m in t.getmembers():
  assert not m.name.startswith('/') and '..' not in pathlib.PurePosixPath(m.name).parts and (m.isdir() or m.isfile())
  p=dest/m.name
  if m.isdir():p.mkdir(parents=True,exist_ok=True,mode=0o755)
  else:
   p.parent.mkdir(parents=True,exist_ok=True,mode=0o755)
   with t.extractfile(m) as src,p.open('xb') as out:shutil.copyfileobj(src,out,65536)
   p.chmod(0o644)
modules=pathlib.Path('/opt/la-plata-it-monitor-pilot/current/node_modules');assert not any(p.is_symlink() for p in modules.rglob('*'))
shutil.copytree(modules,dest/'node_modules')
for p in dest.rglob('*'):
 assert not p.is_symlink();os.chown(p,0,0);p.chmod(0o755 if p.is_dir() else 0o644)
files={str(p.relative_to(dest)):hashlib.file_digest(p.open('rb'),'sha256').hexdigest() for p in dest.rglob('*') if p.is_file()}
(dest/'LAB-MANIFEST.json').write_text(json.dumps(files,sort_keys=True));print(json.dumps({'rootOwned':True,'files':len(files),'sha256':hashlib.file_digest((dest/'LAB-MANIFEST.json').open('rb'),'sha256').hexdigest()}))
`.replace('HASH',sha);
 const result=ssh('sudo python3 -',program);fs.writeFileSync(__dirname+'/LAB-SOURCE.json',result);console.log(result);
}else if(process.argv[2]==='update'){
 for(const n of fs.readdirSync(__dirname).filter(n=>/\.(mjs|cjs)$/.test(n)&&!['lab-control.cjs','launch-lab.cjs'].includes(n))){ssh(pre+'cat > /home/lab/dr-update-'+n,fs.readFileSync(__dirname+'/'+n));ssh(pre+'sudo install -o root -g root -m 644 /home/lab/dr-update-'+n+' /opt/laplata-auth-dr-lab/development/auth-restore-20261204/'+n);}
 console.log('Lab sources updated; prior evidence preserved.');
}else if(process.argv[2]==='retry'){
 const attempt=process.argv[3];if(!/^[1-9][0-9]?$/.test(attempt||''))throw Error('ATTEMPT_REQUIRED');
 const program=String.raw`import pathlib,socket,subprocess,os
assert os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab' and pathlib.Path('/sys/class/dmi/id/sys_vendor').read_text().strip()=='QEMU'
for name in ['laplata-auth-dr-material','laplata-auth-dr-fence-lab']:
 p=pathlib.Path('/var/lib')/name;d=pathlib.Path('/var/lib')/(name+'-attemptATTEMPT');assert p.parent==d.parent==pathlib.Path('/var/lib') and not d.exists();p.rename(d)
q="SELECT count(*) FROM pg_stat_activity WHERE datname='laplata_auth_dr_lab';"
r=subprocess.run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XAt','-d','postgres','-c',q],capture_output=True,text=True);assert r.returncode==0 and r.stdout.strip()=='0'
r=subprocess.run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-X','-v','ON_ERROR_STOP=1','-d','postgres','-c','ALTER DATABASE laplata_auth_dr_lab RENAME TO laplata_auth_dr_lab_attemptATTEMPT']);assert r.returncode==0
`.replaceAll('ATTEMPT',attempt);
 console.log(ssh('sudo python3 -',program));
}else if(process.argv[2]==='seal'){
 const code=String.raw`import pathlib,hashlib,json,socket,os
assert os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab' and pathlib.Path('/sys/class/dmi/id/sys_vendor').read_text().strip()=='QEMU'
d=pathlib.Path('/opt/laplata-auth-dr-lab');old=d/'LAB-MANIFEST.json'
if old.exists():
 target=pathlib.Path('/var/lib/laplata-auth-dr-material/initial-source-manifest.json');assert not target.exists();old.rename(target)
def sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
files=[]
for p in d.rglob('*'):
 assert not p.is_symlink() and p.stat().st_uid==0 and p.stat().st_mode&0o022==0
 if p.is_file() and p.name!='TOOL-MANIFEST.json':files.append({'file':str(p.relative_to(d)),'sha256':sha(p)})
m={'format':'auth-restore-lab-v1','environment':'isolated_lab','productionApproved':False,'baseCandidateManifestSha256':'49f8ec6c67a41f6b09b5aa4e33225dfa15808acd25a78ec5195303ea8a423d79','files':sorted(files,key=lambda r:r['file'])}
p=d/'TOOL-MANIFEST.json';assert not p.exists();p.write_text(json.dumps(m,indent=2)+'\n');p.chmod(0o644)
print(json.dumps({'sha256':sha(p),'files':len(files),'productionApproved':False}))
`;const out=ssh('sudo python3 -',code);fs.writeFileSync(__dirname+'/TOOL.json',out);console.log(out);
}else if(process.argv[2]==='run'){
 console.log(ssh(pre+'sudo systemctl reset-failed laplata-auth-dr-tests.service; sudo systemd-run --unit=laplata-auth-dr-tests --property=MemoryMax=768M --property=MemorySwapMax=0 --property=CPUQuota=50% --property=TasksMax=96 --property=RuntimeMaxSec=1800 /usr/bin/node --test /opt/laplata-auth-dr-lab/development/auth-restore-20261204/test-native.mjs'));
}else if(process.argv[2]==='status'){
 console.log(ssh(pre+"sudo systemctl show laplata-auth-dr-tests.service -p ActiveState,Result,ExecMainStatus,MemoryPeak; sudo journalctl -u laplata-auth-dr-tests.service -n 45 --no-pager -o cat"));
}else if(process.argv[2]==='cli-status'){
 console.log(ssh('sudo python3 -',String.raw`import pathlib,json,socket,subprocess
assert socket.gethostname()=='monitor-phase11-lab'
print(subprocess.run(['/usr/bin/systemctl','show','laplata-auth-dr-cli-tests-r2.service','laplata-auth-dr-startup-lab.service','-p','Id,ActiveState,Result,MainPID,ActiveEnterTimestamp'],capture_output=True,text=True).stdout)
p=pathlib.Path('/var/lib/laplata-auth-dr-fence-lab/fence.json');print(json.dumps({'phase':json.loads(p.read_text())['phase']}))
p=pathlib.Path('/run/lock/la-plata-monitor-deploy.lock');print(json.dumps({'lease':{k:v for k,v in json.loads(p.read_text()).items() if k in ['operation','pid']}}) if p.exists() else json.dumps({'lease':None}))
print(subprocess.run(['/usr/bin/journalctl','-u','laplata-auth-dr-cli-tests-r2.service','-n','12','--no-pager','-o','cat'],capture_output=True,text=True).stdout)
`));
}else if(process.argv[2]==='collect'){
 const output=ssh(pre+'sudo cat /var/lib/laplata-auth-dr-material/RESULT.json');fs.writeFileSync(__dirname+'/NATIVE-RESULT.json',output);console.log(output);
}else throw Error('EXPLICIT_LAB_ACTION_REQUIRED');
