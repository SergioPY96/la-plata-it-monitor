const fs=require('fs'),path=require('path'),cp=require('child_process');
const dir=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs','updater019020-finalpilot'),r=JSON.parse(fs.readFileSync(dir+'/runtime.json'));
if(r.sshPort!==22442||r.networkRestricted!==true)throw Error('isolated_destination');
const pkg=JSON.parse(fs.readFileSync(__dirname+'/PACKAGE.json'));
const p=cp.spawnSync('scp',['-P','22442','-i',dir+'/lab-key','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+dir+'/known_hosts',pkg.archive,'lab@127.0.0.1:/home/lab/backup-stream-r4.zip'],{encoding:'utf8',windowsHide:true,timeout:45000});
if(p.status)throw Error('isolated_transfer_failed');
let script='set -e\ntest "$(hostname)" = monitor-phase11-lab\n';
script+='printf %s '+fs.readFileSync(__dirname+'/seed.sh').toString('base64')+' | base64 -d > /home/lab/backup-stream-seed.sh\n';
if(process.argv.includes('--seed'))script+='sudo systemd-run --unit=laplata-backup-stream-seed --property=RuntimeMaxSec=1200 --property=MemoryMax=96M /bin/bash /home/lab/backup-stream-seed.sh\n';
const python=`import pathlib,zipfile,hashlib,os
p=pathlib.Path('/home/lab/backup-stream-r4.zip');assert hashlib.file_digest(p.open('rb'),'sha256').hexdigest()=='${pkg.sha256}'
d=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4');assert not d.exists();d.mkdir(mode=0o700)
with zipfile.ZipFile(p) as z:
 for r in z.infolist():
  assert not pathlib.Path(r.filename).is_absolute() and '..' not in pathlib.Path(r.filename).parts and r.file_size<16000000
 z.extractall(d)
for base,dirs,files in os.walk(d):
 os.chmod(base,0o700)
 for f in files:os.chmod(pathlib.Path(base)/f,0o600)
print('isolated_package_staged')
`;
script+="sudo python3 -c \"import base64;exec(base64.b64decode('"+Buffer.from(python).toString('base64')+"'))\"\n";
const s=cp.spawnSync(process.execPath,[__dirname+'/../restore-cursor-20261126/lab-ssh.cjs'],{input:script,encoding:'utf8',timeout:45000,env:{...process.env,LAPLATA_LAB_INSTANCE:'updater019020-finalpilot'}});console.log(s.stdout);console.error(s.stderr);process.exitCode=s.status??1;
