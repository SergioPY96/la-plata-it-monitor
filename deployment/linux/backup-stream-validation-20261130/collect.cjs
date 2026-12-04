const fs=require('fs'),cp=require('child_process');
const code=String.raw`import pathlib,json,base64,subprocess,socket
assert socket.gethostname()=='monitor-phase11-lab'
roots={'main':pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal'),'cas':pathlib.Path('/var/lib/la-plata-it-monitor-pilot/pilot-cas-stream-update-20261130'),'hotfix':pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-update-20261130'),'hotfix_rollback':pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-update-20261130-automatic-rollback')}
names=['PROGRESS.json','FAILED.json','COMPLETE.json','POST-BOOT.json','CLI-ROLLBACK.json','CLI-INSTALL.json','SOURCE-CLI-AFTER.json','SOURCE-POSTBOOT.json','SOURCE-BEFORE.json','SOURCE-AFTER.json','SOURCE-RESTORE-MATCH.json','RESOURCE-METRICS.json','RESOURCE-VERIFIED.json','BACKUP-RESULT.json','BACKUP-TESTS.log','UPDATER-NATIVE.log','NATIVE-ENVIRONMENT.json','NATIVE-VERIFIED.json','RESTORE-VERIFIED.json','RESTORE-PROGRESS.json','GUARDIAN-REJECTION.json','ROLLBACK-VERIFIED.json','TOOLING-GUARD-REJECTION.json','APPLIED.json','FUNCTIONAL.log']
names+=['REFERENCE-CORRECTION.json','SOURCE-PRE-STATIC.json','SOURCE-PRE-STATIC-BOUNDS.json','SOURCE-BEFORE-BOUNDS.json','CMS-CAP-VERIFIED.json']
for stem in ['SOURCE-AFTER','SOURCE-CLI-AFTER','SOURCE-POSTBOOT']:names.extend([stem+'-FULL.json',stem+'-SCOPE.json'])
out={}
for tag,root in roots.items():
 for name in names:
  p=root/name
  if p.exists():
   assert p.is_file() and not p.is_symlink() and p.stat().st_size<3000000
   out[tag+'-'+name]=base64.b64encode(p.read_bytes()).decode()
unit=subprocess.run(['systemctl','show','laplata-backup-stream-full.service','-p','ActiveState,Result,ExecMainStatus'],capture_output=True,text=True).stdout
journal=subprocess.run(['journalctl','-u','laplata-backup-stream-full','--no-pager','-n','20'],capture_output=True,text=True).stdout
print(json.dumps({'files':out,'unit':unit,'journal':journal}))
`;
const script="sudo python3 -c \"import base64;exec(base64.b64decode('"+Buffer.from(code).toString('base64')+"'))\"\n";
const r=cp.spawnSync(process.execPath,[__dirname+'/../restore-cursor-20261126/lab-ssh.cjs'],{input:script,encoding:'utf8',timeout:45000,maxBuffer:5000000,env:{...process.env,LAPLATA_LAB_INSTANCE:'updater019020-finalpilot'}});if(r.status!==0)throw Error('collection_failed');const v=JSON.parse(r.stdout);
if(!v.files['main-FAILED.json']&&fs.existsSync(__dirname+'/main-FAILED.json'))fs.renameSync(__dirname+'/main-FAILED.json',__dirname+'/ARCHIVED-FAILED-'+Date.now()+'.json');
for(const [name,b64]of Object.entries(v.files))fs.writeFileSync(__dirname+'/'+name,Buffer.from(b64,'base64'));fs.writeFileSync(__dirname+'/UNIT.json',JSON.stringify({unit:v.unit,journal:v.journal},null,2));
const status={unit:v.unit,progress:v.files['main-PROGRESS.json']?JSON.parse(Buffer.from(v.files['main-PROGRESS.json'],'base64')):null,failure:v.files['main-FAILED.json']?JSON.parse(Buffer.from(v.files['main-FAILED.json'],'base64')):null,completed:!!v.files['main-COMPLETE.json']};fs.writeFileSync(__dirname+'/STATUS.json',JSON.stringify(status,null,2));console.log(JSON.stringify(status));
