// Export only the sealed public candidate; never the guest's private directory.
const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto');
const lab=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/updater019020-authrelease'),c=JSON.parse(fs.readFileSync(lab+'/runtime.json'));if(c.sshPort!==22442||c.networkRestricted!==true)throw Error('ISOLATED_QEMU_REQUIRED');process.kill(c.pid,0);
const code=String.raw`import os,socket,pathlib,json,hashlib,tarfile,sys,re
assert socket.gethostname()=='monitor-phase11-lab' and pathlib.Path('/sys/class/dmi/id/sys_vendor').read_text().strip()=='QEMU'
base=pathlib.Path('/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1')
raw=(base/'MANIFEST.json').read_bytes(); manifest=json.loads(raw)
pin=json.loads(pathlib.Path('/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/PACKAGE.json').read_text())['manifestSha256']
assert hashlib.sha256(raw).hexdigest()==pin
names=['MANIFEST.json']+[r['file'] for r in manifest['files']]
assert len(names)==len(set(names))
assert set(names)=={str(f.relative_to(base)) for f in base.rglob('*') if f.is_file()}
for r in manifest['files']:
 p=base/r['file']; assert p.is_file() and not p.is_symlink() and p.stat().st_uid==0 and p.stat().st_mode&0o022==0
 assert hashlib.file_digest(p.open('rb'),'sha256').hexdigest()==r['sha256']
 # Documentation quotes of a PEM header are not private keys. Reject actual PEM blocks.
 assert not re.search(rb'-----BEGIN (?:RSA |EC |DSA |ENCRYPTED |OPENSSH )?PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]{64,}-----END (?:RSA |EC |DSA |ENCRYPTED |OPENSSH )?PRIVATE KEY-----',p.read_bytes())
with tarfile.open(fileobj=sys.stdout.buffer,mode='w|') as t:
 for name in sorted(names):
  p=base/name;info=t.gettarinfo(str(p),arcname=name);info.uid=info.gid=0;info.uname=info.gname='';info.mtime=0;info.mode=0o644
  with p.open('rb') as f:t.addfile(info,f)
`;
const args=['-p','22442','-i',lab+'/lab-key','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+lab+'/known_hosts','lab@127.0.0.1','sudo python3 -'];
if(process.argv.length>3||process.argv[2]&&!['--repeat'].includes(process.argv[2]))throw Error('EXPLICIT_EXPORT_MODE');
const out=path.resolve(__dirname,process.argv[2]?'../la-plata-auth-020-021-lab-r11.repro.tar':'../la-plata-auth-020-021-lab-r11.tar'),fd=fs.openSync(out,'wx');try{const r=cp.spawnSync('ssh',args,{input:code,stdio:['pipe',fd,'pipe'],windowsHide:true,timeout:120000});if(r.status!==0){fs.writeFileSync(out+'.error.log',r.stderr||'');throw Error('PUBLIC_EXPORT_FAILED');}}finally{fs.closeSync(fd);}
const hash=crypto.createHash('sha256'),stream=fs.createReadStream(out);stream.on('data',b=>hash.update(b));stream.on('end',()=>{const info={file:path.basename(out),sha256:hash.digest('hex'),bytes:fs.statSync(out).size,productionApproved:false,scope:'isolated_lab'};fs.writeFileSync(out+'.json',JSON.stringify(info,null,2)+'\n');console.log(JSON.stringify(info));});
