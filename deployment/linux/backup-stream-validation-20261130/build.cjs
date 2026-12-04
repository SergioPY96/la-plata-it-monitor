const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.resolve(__dirname,'../../..'),digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const oldPackage=root+'/artifacts/la-plata-linux-pilot-cas-20261128-r1-final';
const oldArchive=root+'/artifacts/la-plata-linux-pilot-cas-20261128-r1-final.zip';
if(digest(fs.readFileSync(oldArchive))!=='5df5d86c2123e122c4631632aa2bb3799ec6ee7bc4af15f7c2223eb355a8b644')throw Error('baseline_archive');
const original=JSON.parse(fs.readFileSync(__dirname+'/../pilot-operational-20261130/BACKUP-DIAGNOSIS.json'));
const source=JSON.parse(original.stdout).backupSources['bounded-backup.cjs'];
if(digest(source)!=='db87190b414f651547ec9e51bc9a6b0a65803ae83855c98593d29d7050a4fab9')throw Error('baseline_source');
const from="'cms','-encrypt','-binary'",to="'cms','-encrypt','-stream','-binary'";
if(source.split(from).length!==2)throw Error('exact_change');
const candidate=source.replace(from,to);
const destination=path.resolve(process.argv[2]),archive=path.resolve(process.argv[3]);
if(fs.existsSync(destination)||fs.existsSync(archive))throw Error('immutable_new_output_required');
fs.mkdirSync(destination,{recursive:true});
const copy=(a,b)=>{fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(a,b);};
const oldManifest=JSON.parse(fs.readFileSync(oldPackage+'/MANIFEST.json'));
if(digest(fs.readFileSync(oldPackage+'/MANIFEST.json'))!=='398c9d648b2fe0833cfa88c4f6f883d64de718ed09f898029a7f873124b14939')throw Error('baseline_manifest_pin');
for(const r of [...oldManifest.files,...oldManifest.support]){
 if(digest(fs.readFileSync(oldPackage+'/'+r.file))!==r.sha256)throw Error('old_payload');
 copy(oldPackage+'/'+r.file,destination+'/cas/'+r.file);
}
const toolRows=JSON.parse(fs.readFileSync(__dirname+'/baseline-linux-files.json'));
if(require(oldPackage+'/r7/policy.cjs').treeHash(toolRows,'linux/')!==oldManifest.baselineToolingHash)throw Error('baseline_tooling');
const changed=toolRows.map(r=>r.file==='linux/production-6518/profile/bounded-backup.cjs'?{...r,sha256:digest(candidate)}:r);
if(changed.filter((r,i)=>r.sha256!==toolRows[i].sha256).length!==1)throw Error('one_tool_only');
const toolingHash=require(oldPackage+'/r7/policy.cjs').treeHash(changed,'linux/');
const nextVersion='6.5.42-pilot-cas-backup-stream-20261130-r4';
const codeFile=destination+'/cas/code-update.cjs';let code=fs.readFileSync(codeFile,'utf8');
code=code.replaceAll('6.5.42-pilot-cas-20261128-r1',nextVersion).replaceAll('pilot-cas-update-20261128','pilot-cas-stream-update-20261130');
const prior="const hash=f=>P.digest(fs.readFileSync(f)),read=f=>JSON.parse(fs.readFileSync(f,'utf8'));";
if(!code.includes(prior))throw Error('hash_adaptation');
code=code.replace(prior,"function hash(f){const h=crypto.createHash('sha256'),b=Buffer.alloc(65536),fd=fs.openSync(f,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);try{let n;while((n=fs.readSync(fd,b,0,b.length,null)))h.update(b.subarray(0,n));return h.digest('hex');}finally{fs.closeSync(fd);}}\nconst read=f=>JSON.parse(fs.readFileSync(f,'utf8'));");
fs.writeFileSync(codeFile,code);
let restore=fs.readFileSync(destination+'/cas/restore-proof.py','utf8').replaceAll('pilot-cas-update-20261128','pilot-cas-stream-update-20261130');
const oldDec="dec = subprocess.Popen(['/usr/bin/openssl', 'cms', '-decrypt', '-binary', '-inform', 'DER',";
if(!restore.includes(oldDec))throw Error('restore_adaptation');
restore=restore.replace(oldDec,"dec_unit=unit+'-decode-'+db\n            clients.append(dec_unit)\n            ensure(backup.stat().st_size <= 192*1024**2, 'encrypted_snapshot_exceeds_validated_decode_budget')\n            dec = subprocess.Popen(['/usr/bin/systemd-run','--quiet','--wait','--pipe','--unit='+dec_unit,\n                  '--property=RuntimeMaxSec=1800','--property=MemoryMax=1G','--property=MemorySwapMax=0',\n                  '--property=CPUQuota=25%','--property=TasksMax=16','--property=NoNewPrivileges=yes',\n                  '--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=PrivateNetwork=yes',\n                  '/usr/bin/openssl', 'cms', '-decrypt', '-binary', '-inform', 'DER',");
// Exact table/cursor comparison stays unchanged. Decoder is a separate bounded cgroup.
restore=restore.replace("'comparisonClientMemoryMaxBytes':96*1024**2,","'comparisonClientMemoryMaxBytes':96*1024**2,\n          'decoderMemoryMaxBytes':1024**3,'validatedMaximumCiphertextBytes':192*1024**2,");
// The larger representative fixture needs a bounded recovery window distinct
// from the unchanged 30-minute backup-production deadline. Keep all I/O caps.
restore=restore.replace('res.wait(timeout=1800)','res.wait(timeout=3600)').replace(":1800s'",":3600s'")
 .replace("'--property=RuntimeMaxSec=5400'","'--property=RuntimeMaxSec=10800'")
 .replace("'restoreDeadlineSeconds':1800,'isolatedClusterLifetimeSeconds':5400","'restoreDeadlineSeconds':3600,'isolatedClusterLifetimeSeconds':10800");
restore=restore.replace('def main():',"def restore_interrupted(signum, frame):\n    raise RuntimeError('restore_interrupted')\n\ndef main():\n    signal.signal(signal.SIGTERM, restore_interrupted)");
fs.writeFileSync(destination+'/cas/restore-proof.py',restore);
fs.writeFileSync(destination+'/bounded-backup.original.cjs',source);fs.writeFileSync(destination+'/bounded-backup.stream.cjs',candidate);
copy(__dirname+'/backup-update.cjs',destination+'/backup-update.cjs');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(r=>r.isDirectory()?walk(d+'/'+r.name):[d+'/'+r.name]);
function manifest(dir,base){const rows=walk(dir).filter(f=>path.basename(f)!=='MANIFEST.json').map(f=>({file:path.relative(dir,f).replaceAll('\\','/'),sha256:digest(fs.readFileSync(f))})).sort((a,b)=>a.file.localeCompare(b.file,'en'));return {...base,files:rows.filter(r=>r.file.startsWith('release/')),support:rows.filter(r=>!r.file.startsWith('release/'))};}
const cm=manifest(destination+'/cas',{...oldManifest,version:nextVersion,baselineToolingHash:toolingHash});
fs.writeFileSync(destination+'/cas/MANIFEST.json',JSON.stringify(cm,null,2)+'\n');
// The outer manifest includes the nested manifest as well.
const rows=walk(destination).map(f=>({file:path.relative(destination,f).replaceAll('\\','/'),sha256:digest(fs.readFileSync(f))})).sort((a,b)=>a.file.localeCompare(b.file,'en'));
const m={format:'protected-backup-stream-hotfix-v1',version:'6.5.42-backup-stream-20261130-r4',schema:20,productionDeploymentApproved:false,baselineToolingHash:oldManifest.baselineToolingHash,toolingHash,baselineReleaseSha256:oldManifest.baselineReleaseSha256,oldSourceSha256:digest(source),newSourceSha256:digest(candidate),casManifestSha256:digest(fs.readFileSync(destination+'/cas/MANIFEST.json')),linuxFiles:toolRows,files:rows};
fs.writeFileSync(destination+'/MANIFEST.json',JSON.stringify(m,null,2)+'\n');
const zip=require(root+'/backend/scripts/build-monitoring-phase11.cjs').zip;
const sha256=zip(destination,archive),repro=archive+'.repro';if(zip(destination,repro)!==sha256)throw Error('not_reproducible');
const result={version:m.version,archive,sha256,manifestSha256:digest(fs.readFileSync(destination+'/MANIFEST.json')),casManifestSha256:m.casManifestSha256,toolingHash,sourceArchiveSha256:digest(fs.readFileSync(oldArchive)),reproducible:true,productionModified:false};
fs.writeFileSync(__dirname+'/PACKAGE.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
