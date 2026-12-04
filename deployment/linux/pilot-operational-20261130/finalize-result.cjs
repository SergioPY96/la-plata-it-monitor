const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.resolve(__dirname,'../../..'),here=__dirname;
const expected={
 'artifacts/la-plata-linux-pilot-cas-20261128-r1-final.zip':'5df5d86c2123e122c4631632aa2bb3799ec6ee7bc4af15f7c2223eb355a8b644',
 'artifacts/pilot-observer-0103-20261130-r3.zip':'bada4ba9bd913edcb645dfe545f24765e709e37122cf00a98a8cc77c9e8e027c',
 'artifacts/LaPlataITMonitor-visual-20261127-r5.exe':'619776f532b009a4359c467cd35e4337cd430ceb19f084e2033785f3c8dcf3fc'};
for(const [file,hash]of Object.entries(expected)){const actual=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');if(actual!==hash)throw Error('artifact_changed:'+file);}
const preservation=JSON.parse(fs.readFileSync(path.join(here,'INTERVAL-PRESERVATION.json')));
if(!preservation.unchanged||!preservation.deploymentUnchanged||preservation.targets.some(x=>x.interval!==900))throw Error('production_preservation_failed');
const native=fs.readFileSync(path.join(here,'NATIVE.log'),'utf8');if(!native.includes('# pass 60')||!native.includes('# fail 0'))throw Error('native_receipt_failed');
const result={reportedAt:new Date().toISOString(),status:'blocked_before_apply',blocker:'existing_backup_service_cgroup_oom',productionEvidenceAt:preservation.at,activeVersion:'6.5.42-monitoring-phase1.1',activeDeployment:'20261126T210558Z-ba71ac20',schema:20,backendActiveAtEvidence:true,guardPassedAtEvidence:true,devices:64,dvrs:63,pilotIntervalsSeconds:{5:900,11:900},allDeviceConfigurationsUnchanged:true,mainUpdateApplied:false,migrationsApplied:false,observerInstalledInProduction:false,pilotActivated:false,realObservationStarted:false,encryptedFreshBackupCompleted:false,productionBackupRestorationValidated:false,labNativeTests:{passed:60,failed:0,skipped:0},syntheticStreamEncryption160MiB:true,syntheticDecryptionContentVerifiedAt1GiBBudget:true,backupHotfixApplied:false,windowsR5Updated:false,artifacts:expected};
fs.writeFileSync(path.join(here,'RESULTADO.json'),JSON.stringify(result,null,2)+'\n');
const files=fs.readdirSync(here).filter(f=>fs.statSync(path.join(here,f)).isFile()&&f!=='SHA256SUMS.txt').sort();
fs.writeFileSync(path.join(here,'SHA256SUMS.txt'),files.map(f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(here,f))).digest('hex')+'  '+f).join('\n')+'\n');
console.log(JSON.stringify({status:result.status,nativeTests:60,artifactsVerified:3,report:'INFORME.md'}));
