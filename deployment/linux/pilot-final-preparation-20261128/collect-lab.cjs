// Read-only collector. The SSH helper is restricted to the isolated localhost VM.
const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path');
const action=process.argv[2]||'status';if(!['status','collect'].includes(action))throw Error('action');
const code=String.raw`import pathlib,json,base64,subprocess,socket,stat
assert socket.gethostname()=='monitor-phase11-lab'
root=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/pilot-cas-update-20261128')
names=['RESTORE-VERIFIED.json','NATIVE-ENVIRONMENT.json','NATIVE-VERIFIED.json','GUARDIAN-REJECTION.json','ROLLBACK-VERIFIED.json','FUNCTIONAL.log','FAILED.json','RESTORE-PROGRESS.json']
out={}
for name in names:
 p=root/name
 if p.exists():
  s=p.lstat();assert stat.S_ISREG(s.st_mode) and s.st_uid==0 and not s.st_mode&0o022 and s.st_size<2097152
  out[name]=base64.b64encode(p.read_bytes()).decode()
unit=subprocess.run(['systemctl','show','laplata-cas-final-rehearsal.service','-p','ActiveState,Result,ExecMainStatus'],capture_output=True,text=True,check=True).stdout
print(json.dumps({'files':out,'unit':unit}))
`;
const script='sudo python3 -c "import base64;exec(base64.b64decode(\''+Buffer.from(code).toString('base64')+'\'))"\n';
const r=cp.spawnSync(process.execPath,[path.resolve(__dirname,'../restore-cursor-20261126/lab-ssh.cjs')],{input:script,encoding:'utf8',timeout:30000,maxBuffer:16000000,env:{...process.env,LAPLATA_LAB_INSTANCE:'updater019020-finalpilot'}});
if(r.error||r.status!==0)throw Error('isolated_collection_failed:'+(r.error?.code||r.status));
const v=JSON.parse(r.stdout),decoded=n=>v.files[n]?Buffer.from(v.files[n],'base64').toString('utf8'):null;
if(action==='collect'){
 for(const name of ['RESTORE-VERIFIED.json','NATIVE-VERIFIED.json','GUARDIAN-REJECTION.json','ROLLBACK-VERIFIED.json'])if(!v.files[name])throw Error('incomplete_evidence:'+name);
 const proof=JSON.parse(decoded('NATIVE-VERIFIED.json'));if(proof.passed!==true)throw Error('native_not_passed');
 for(const [name,data]of Object.entries(v.files))fs.writeFileSync(path.join(__dirname,name),Buffer.from(data,'base64'));
 fs.writeFileSync(path.join(__dirname,'NATIVE-UNIT.txt'),v.unit);
}
console.log(JSON.stringify({unit:v.unit,progress:decoded('RESTORE-PROGRESS.json')?JSON.parse(decoded('RESTORE-PROGRESS.json')):null,verified:!!v.files['NATIVE-VERIFIED.json'],failure:decoded('FAILED.json')?JSON.parse(decoded('FAILED.json')):null}));
