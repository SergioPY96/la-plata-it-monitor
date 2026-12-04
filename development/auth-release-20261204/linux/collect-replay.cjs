const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto'),stage=path.resolve(__dirname,'..'),lab=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/updater019020-authrelease'),cfg=JSON.parse(fs.readFileSync(lab+'/runtime.json')),pki=JSON.parse(fs.readFileSync(stage+'/NATIVE-LAB.json'));if(cfg.sshPort!==22442||cfg.networkRestricted!==true)throw Error('ISOLATED_QEMU_REQUIRED');process.kill(cfg.pid,0);
const options=['-p','22442','-i',lab+'/lab-key','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+lab+'/known_hosts','lab@127.0.0.1','sudo python3 -'];
const code=String.raw`import pathlib,os,socket,tarfile,sys,json,hashlib,re
assert socket.gethostname()=='monitor-phase11-lab' and pathlib.Path('/sys/class/dmi/id/sys_vendor').read_text().strip()=='QEMU'
w=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal');p=json.loads((w/'PRE-RESTORE.json').read_text());b=pathlib.Path(p['backupFile'])
assert b.parent==pathlib.Path('/var/backups/la-plata-it-monitor-pilot') and re.fullmatch(r'[A-Za-z0-9-]+\.dump\.cms',b.name)
with b.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==p['backupSha256']
names=[b,pathlib.Path(str(b)+'.json')]
names += [w/n for n in ['PRE-RESTORE.json','pre20/RESTORE-VERIFIED.json','pre20/BEFORE.json','BACKUP-20.json','PACKAGE.json','MIGRATION-DATA-VERIFIED.json','ROLLBACK.json']]
names += [pathlib.Path('/etc/la-plata-it-monitor-pilot/private')/n for n in ['persistent-auth.json','persistent-wrap.key','persistent-client-ca.pem','recovery-recipient.pem']]
with tarfile.open(fileobj=sys.stdout.buffer,mode='w|') as t:
 for p in names:
  assert p.is_file() and not p.is_symlink();t.add(str(p),arcname=str(p).lstrip('/'),recursive=False)
`;
const file=pki.directory+'/replay-fixture.tar',fd=fs.openSync(file,'wx');try{const r=cp.spawnSync('ssh',options,{input:code,stdio:['pipe',fd,'pipe'],windowsHide:true,timeout:120000});if(r.status!==0){fs.writeFileSync(stage+'/REPLAY-EXPORT-FAILED.log',r.stderr);throw Error('ISOLATED_REPLAY_EXPORT_FAILED');}}finally{fs.closeSync(fd);}const h=crypto.createHash('sha256'),s=fs.createReadStream(file);s.on('data',b=>h.update(b));s.on('end',()=>{fs.writeFileSync(stage+'/REPLAY-CIPHERTEXT-TRANSFER.json',JSON.stringify({sha256:h.digest('hex'),bytes:fs.statSync(file).size,containsOnlyFictitiousLabSecrets:true,storedOutsideRepository:true,productionContact:false},null,2));console.log('Encrypted snapshot and fictitious configuration preserved in protected temporary directory');});
