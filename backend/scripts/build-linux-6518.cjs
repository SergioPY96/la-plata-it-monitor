const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');const {files,copy,buildRelease}=require('./build-vm-lab.cjs');
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function map(s){return s.replaceAll('production-6512','production-6518/profile').replaceAll('6.5.12','6.5.18').replaceAll('PREPARE_SINGLE_HOST_6512','PREPARE_MANUAL_PILOT_6518').replaceAll('laplata_monitor_prod','laplata_monitor_pilot').replaceAll('lp_monitor_','lp_monitor_pilot_').replaceAll('laplatamonitor.slice','laplatamonitor-pilot.slice').replaceAll('laplata-monitor','laplata-monitor-pilot').replaceAll('la-plata-it-monitor','la-plata-it-monitor-pilot').replaceAll('laplata_monitor\'','laplata_monitor_pilot\'').replaceAll('inet laplata_monitor ','inet laplata_monitor_pilot ').replaceAll('8443','9443').replaceAll('monitor-backend.internal','monitor-pilot-backend.internal');}
function replace(s,a,b){if(!s.includes(a))throw Error('Fuente base cambió: revisar adaptación');return s.replace(a,b);}
function render(project,out){
 const linux=path.join(project,'deployment/linux'),own=path.join(linux,'production-6518');fs.mkdirSync(out,{recursive:true});
 const rootFiles=['lib.cjs','migrate.cjs','health.cjs','backup.cjs','postgresql/01-create.sql','postgresql/02-policy.sql','templates/backend.env.template','templates/service.json','templates/migration.json.template','templates/operator.json.template','templates/pg_service.conf.template'];
 for(const name of rootFiles){let s=map(fs.readFileSync(path.join(linux,name),'utf8'));if(name==='lib.cjs')s=s.replace(".name!=='la-plata-it-monitor-pilot'",".name!=='la-plata-it-monitor'");fs.mkdirSync(path.dirname(path.join(out,name)),{recursive:true});fs.writeFileSync(path.join(out,name),s);}
 const generated=['guard.cjs','storage.cjs','limits.cjs','policy.json','bounded-backup.cjs','manage.cjs','ensure-network.cjs','journal.conf'];
 for(const name of generated){let s=map(fs.readFileSync(path.join(linux,'production-6512',name),'utf8'));
  if(name==='limits.cjs')s=s.replaceAll('/laplatamonitor-pilot.slice','/laplatamonitor.slice/laplatamonitor-pilot.slice');
  if(name==='policy.json'){const p=JSON.parse(s);p.initialPhase='manual_pilot';p.network.phase='manual_pilot';s=JSON.stringify(p,null,2);}
  if(name==='guard.cjs'){
   s=replace(s,"'commissioning.json'","'pilot.json'");
   s=replace(s,'N.approve(table,c,actualUid);',"N.approve(table,c,actualUid); const p=JSON.parse(fs.readFileSync(PRIVATE+'/pilot.json')); if(JSON.stringify(require('../manual.cjs').approval(p))!==JSON.stringify(require('../manual.cjs').approval(c))||p.approvalReference!==c.approvalReference||p.expiresAt!==c.expiresAt||p.encryptedInterface!==c.encryptedInterface||p.channelApprovalReference!==c.channelApprovalReference||p.channelEvidenceSha256!==c.channelEvidenceSha256||p.caFile!==c.caFile)throw Error('pilot_policy_changed');");
   s=replace(s,'const real=release();',"await require('../commissioning-check.cjs').main(); const real=release();");
   s=replace(s,"const s=S.securePath(STATE);","const p=JSON.parse(fs.readFileSync(PRIVATE+'/pilot.json')); require('../manual.cjs').approval(p);const s=S.securePath(STATE);");
   s=replace(s,"if(row.ok!==true||","if(row.pilotPolicyHash!==digest(fs.readFileSync(PRIVATE+'/pilot.json'))||row.ok!==true||");
   s=replace(s,'snapshot,ioDevice:c.ioDevice,','snapshot,ioDevice:c.ioDevice,pilotPolicyHash:digest(fs.readFileSync(PRIVATE+\'/pilot.json\')),');
  }
  if(name==='guard.cjs'){
   s=replace(s,"const p=JSON.parse(fs.readFileSync(PRIVATE+'/pilot.json')); require('../manual.cjs').approval(p);const s=S.securePath(STATE);","const backup=unit==='la-plata-it-monitor-pilot-backup.service';const policyFile=backup?ADMIN+'/host-approval.json':PRIVATE+'/pilot.json';const p=JSON.parse(fs.readFileSync(policyFile));require('../manual.cjs').approval(p);const s=S.securePath(STATE);");
   s=replace(s,"row.pilotPolicyHash!==digest(fs.readFileSync(PRIVATE+'/pilot.json'))","(backup?row.hostApprovalHash:row.pilotPolicyHash)!==digest(fs.readFileSync(policyFile))");
   s=replace(s,"snapshot,ioDevice:c.ioDevice,pilotPolicyHash:","snapshot,ioDevice:c.ioDevice,hostApprovalHash:digest(fs.readFileSync(ADMIN+'/host-approval.json')),pilotPolicyHash:");
  }
  if(name==='guard.cjs'){
   s=replace(s,"v.HOST!=='127.0.0.1'","v.HOST!==require('../client-access.cjs').configuration(c).bindAddress");
   s=replace(s,'const actualUid=Number(',"require('../authorization.cjs').verifyHost(c);const actualUid=Number(");
   const old="if(JSON.stringify(require('../manual.cjs').approval(p))!==JSON.stringify(require('../manual.cjs').approval(c))||p.approvalReference!==c.approvalReference||p.expiresAt!==c.expiresAt||p.encryptedInterface!==c.encryptedInterface||p.channelApprovalReference!==c.channelApprovalReference||p.channelEvidenceSha256!==c.channelEvidenceSha256||p.caFile!==c.caFile)throw Error('pilot_policy_changed');";
   s=replace(s,old,"require('../manual.cjs').approval(p);require('../manual.cjs').approval(c);if(require('../manual.cjs').policyIdentity(p)!==require('../manual.cjs').policyIdentity(c))throw Error('pilot_policy_changed');");
   s=s.replace("'node_changed',","'node_changed','authorization_revoked','authorization_invalid','critical_change_unapproved','deployment_integrity_mismatch','tls_invalid',");
  }
  if(name==='ensure-network.cjs'){s=s.replace("let current=run(","require('../authorization.cjs').verifyHost(c);let current=run(");s=s.replace('N.render(c.uid)','N.render(c.uid,c)').replace("c.phase!=='empty'","c.phase!=='manual_pilot'").replace("phase:'empty'","phase:'manual_pilot'");}
  fs.mkdirSync(path.join(out,'profile'),{recursive:true});fs.writeFileSync(path.join(out,'profile',name),s);
 }
 for(const f of files(path.join(linux,'production-6512/units'))){const rel=map(path.relative(path.join(linux,'production-6512/units'),f));let s=map(fs.readFileSync(f,'utf8'));if(path.basename(f)==='la-plata-it-monitor-block.service')s=s.replace('--no-block stop la-plata-it-monitor-pilot.service','--no-block stop la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.timer la-plata-it-monitor-pilot-backup.service la-plata-it-monitor-pilot-backup.timer');if(path.basename(f)==='la-plata-it-monitor-guard.service')s=s.replace('After=','After=postgresql@16-main.service ');s=s.replace('/opt/la-plata-it-monitor-pilot/current/backend/src/windows-service/entry.js','/opt/la-plata-it-monitor-pilot/tools/production-6518/entry.cjs');const target=path.join(out,'profile/units',rel);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,s);}
 for(const n of ['03-role-limits.sql','04-smoke-runtime.sql'])fs.writeFileSync(path.join(out,'postgresql',n),map(fs.readFileSync(path.join(linux,'production-658/postgresql',n),'utf8')));
 for(const n of ['client-access.cjs','health.cjs','authorization.cjs','manual.cjs','entry.cjs','network.cjs','commissioning-check.cjs','verify.cjs','prepare.cjs','INSTALLATION.md','nginx.conf.template','proxy.conf.template','05-manual-only.sql']){const target=path.join(out,n==='05-manual-only.sql'?'postgresql/'+n:n);copy(path.join(own,n),target);}
 copy(path.join(own,'backup.timer'),path.join(out,'profile/units/la-plata-it-monitor-pilot-backup.timer'));
 fs.writeFileSync(path.join(out,'profile/verify.cjs'),"module.exports=require('../verify.cjs');\n");
 fs.writeFileSync(path.join(out,'profile/network.cjs'),"module.exports=require('../network.cjs');\n");
 fs.writeFileSync(path.join(out,'profile/initial-check.cjs'),"require('../commissioning-check.cjs').main().catch(()=>{console.error('Piloto bloqueado.');process.exitCode=1;});\n");
 const template={version:2,phase:'manual_pilot',transport:'blocked',approvalReference:'NOT_AUTHORIZED',operationAuthorization:{version:1,mode:'persistent',scope:'backend_service',id:null,revision:0,state:'revoked',approvedAt:null,approvedBy:'NOT_AUTHORIZED',reference:'NOT_AUTHORIZED',revokedAt:null,criticalConfigurationSha256:null},uid:0,ioDevice:'REEMPLAZAR_MAJOR_MINOR',nftSha256:'REEMPLAZAR_HASH_NORMALIZADO',nodeSha256:'REEMPLAZAR_HASH_NODE',walDirectory:'/var/lib/postgresql/16/main/pg_wal'};
 fs.writeFileSync(path.join(out,'pilot.json.template'),JSON.stringify(template,null,2));
 require('./boot-hardening-6532.cjs').harden(out);
 return out;
}
function build(project,destination){project=fs.realpathSync(project);destination=path.resolve(destination);if(fs.existsSync(destination)||!path.basename(destination).startsWith('la-plata-linux-6518'))throw Error('Salida nueva exclusiva requerida');const rel=path.relative(destination,project);if(!rel||!rel.startsWith('..')&&!path.isAbsolute(rel))throw Error('Salida insegura');require('./verify-client-provenance.cjs').verify(project);
 fs.mkdirSync(destination,{recursive:true});buildRelease(project,path.join(destination,'release'));for(const f of files(path.join(destination,'release')))if(path.relative(path.join(destination,'release'),f).split(path.sep).includes('.bin'))fs.unlinkSync(f);
 render(project,path.join(destination,'linux/production-6518'));
 const entries=files(destination).map(f=>({file:path.relative(destination,f).split(path.sep).join('/'),sha256:hash(f)})).sort((a,b)=>a.file.localeCompare(b.file,'en'));
 const schemaHash=crypto.createHash('sha256').update(entries.filter(f=>f.file.startsWith('release/database/migrations/')).map(f=>f.file+':'+f.sha256).sort().join('\n')).digest('hex');
 const m={stage:'6.5.5',deploymentStage:'6.5.18',deliveryStage:'6.5.18',applicationStage:'6.5.16',id:new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')+'-'+crypto.randomBytes(4).toString('hex'),schemaHash,installationApproved:false,nativeValidation:'pending',monitoringEnabled:false,realPilotApproved:false,files:entries};fs.writeFileSync(path.join(destination,'manifest.json'),JSON.stringify(m,null,2));return require(path.join(destination,'linux/production-6518/verify.cjs')).verify(destination);}
module.exports={build,render,map};if(require.main===module){try{console.log(JSON.stringify(build(path.resolve(__dirname,'../..'),process.argv[2]||path.resolve(__dirname,'../../artifacts/la-plata-linux-6518'))));}catch(error){console.error('No se generó un piloto verificado: revisar fuentes y salida nueva. '+error.message);process.exitCode=1;}}
