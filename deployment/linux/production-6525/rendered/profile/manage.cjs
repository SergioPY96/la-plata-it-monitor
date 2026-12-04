// No instala por defecto. Ninguna accion ejecuta SQL, Nginx, nft o start/enable.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');const L=require('../lib.cjs'),V=require('./verify.cjs');
const ROOT=L.ROOT,UNIT=L.UNIT;
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
function plan(bundle){const {manifest}=L.verifyBundle(bundle);V.verify(bundle);return {id:manifest.id,action:'prepare-files',service:UNIT,start:false,enable:false,migrate:false,nginxChanges:false,firewallChanges:false,storage:'protected_directories_existing_ext4',monitoringEnabled:false};}
function toolingHash(m){return hash(m.files.filter(f=>f.file.startsWith('linux/')).map(f=>f.file+':'+f.sha256).sort().join('\n'));}
function copy(from,to){if(fs.existsSync(to))throw Error('destination_exists');const s=fs.lstatSync(from);if(s.isSymbolicLink())throw Error('source_link');if(s.isDirectory()){fs.mkdirSync(to,{mode:0o755});fs.chmodSync(to,0o755);for(const n of fs.readdirSync(from))copy(path.join(from,n),path.join(to,n));}else{fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);fs.chmodSync(to,0o644);}}
function newDir(file,mode=0o755,gid=0){if(fs.existsSync(file))throw Error('directory_exists');fs.mkdirSync(file,{mode});fs.chmodSync(file,mode);fs.chownSync(file,0,gid);}
function writeState(value){L.atomic(ROOT+'/deployment.json',JSON.stringify(value),0o600);}
function state(){return JSON.parse(fs.readFileSync(L.adminFile(ROOT+'/deployment.json')));}
function saveManifest(bundle){const file=ROOT+'/manifests/'+bundle.manifest.id+'.json';fs.writeFileSync(file,JSON.stringify(bundle.manifest),{mode:0o644,flag:'wx'});}
function verifyRelease(id){const m=JSON.parse(fs.readFileSync(ROOT+'/manifests/'+id+'.json'));if(m.id!==id)throw Error('manifest_id');const root=ROOT+'/releases/'+id,expected=m.files.filter(f=>f.file.startsWith('release/'));if(L.list(root).length!==expected.length)throw Error('release_extra_or_missing');for(const f of expected){const p=path.join(root,f.file.slice(8));L.owned(p);if(hash(fs.readFileSync(p))!==f.sha256)throw Error('release_corrupt');}}
function select(id){if(!/^\d{8}T\d{6}Z-[a-f0-9]{8}$/.test(id))throw Error('release_id');const target=ROOT+'/releases/'+id;L.owned(target,{directory:true});verifyRelease(id);const next=ROOT+'/current.next';fs.symlinkSync(target,next);fs.renameSync(next,ROOT+'/current');}
function checkIdle(){L.assertStopped();const status=L.command('/usr/bin/systemctl',['is-enabled',UNIT]);if(!['disabled','not-found'].includes(status))throw Error('disable_explicitly_before_deployment');}
async function main(args){
 const [action,bundle,...flags]=args;if(!['plan','install','update','rollback'].includes(action)||!bundle)throw Error('arguments');const p=plan(bundle);if(action==='plan'){if(flags.length)throw Error('plan_readonly');return p;}
 if(flags.length!==2||flags[0]!=='--apply'||flags[1]!=='--confirm=PREPARE_MANUAL_PILOT_6518')throw Error('confirmation');L.linux();if(!/^v24\./.test(process.version))throw Error('node24_required');
 const b=L.verifyBundle(bundle);for(const f of [b.root,...L.list(b.root)])L.owned(f);
 L.assertStopped();
 const lock='/run/lock/la-plata-monitor-deploy.lock';const fd=fs.openSync(lock,'wx',0o600);fs.closeSync(fd);
 try{
  if(action==='install'){
   const base='/etc/la-plata-it-monitor-pilot',logs='/var/lib/la-plata-it-monitor-pilot/logs',backups='/var/backups/la-plata-it-monitor-pilot';
   const unitFiles=fs.readdirSync(b.root+'/linux/production-6518/profile/units').filter(n=>/\.(service|timer|slice)$/.test(n));
   for(const f of [ROOT,base,logs,backups,...unitFiles.map(n=>'/etc/systemd/system/'+n),'/etc/systemd/journald@la-plata-it-monitor-pilot.conf','/etc/systemd/system/systemd-journald@la-plata-it-monitor-pilot.service.d/10-monitor.conf'])if(fs.existsSync(f)||(()=>{try{fs.lstatSync(f);return true;}catch{return false;}})())throw Error('unmanaged_collision');
   for(const name of unitFiles){const r=require('node:child_process').spawnSync('/usr/bin/systemctl',['show',name,'--property=FragmentPath','--value'],{encoding:'utf8',timeout:5000});if(r.error||r.status===0&&r.stdout.trim())throw Error('existing_unit');}
   const get=(kind)=>{try{L.command('/usr/bin/getent',[kind,'laplata-monitor-pilot']);return true;}catch{return false;}};if(get('passwd')||get('group'))throw Error('account_collision');
   const stat=fs.statfsSync('/');if(Number(stat.type)!==0xef53||Number(stat.bavail)*Number(stat.bsize)<56*2**30)throw Error('initial_space_or_filesystem');
   L.command('/usr/sbin/useradd',['--system','--user-group','--no-create-home','--home-dir','/nonexistent','--shell','/usr/sbin/nologin','laplata-monitor-pilot']);const gid=Number(L.command('/usr/bin/id',['-g','laplata-monitor-pilot']));
   newDir(ROOT);newDir(ROOT+'/releases');newDir(ROOT+'/manifests');newDir(base);newDir(base+'/private',0o750,gid);newDir(base+'/admin',0o700);
   L.owned('/var/lib/la-plata-it-monitor-pilot',{directory:true});newDir(logs,0o750);newDir(logs+'/nginx',0o750);newDir(backups,0o700);
   copy(b.root+'/release',ROOT+'/releases/'+b.manifest.id);copy(b.root+'/linux',ROOT+'/tools');
   // Directorios de configuracion quedan vacios: provision posterior, nunca secretos del puesto.
   for(const name of unitFiles)copy(b.root+'/linux/production-6518/profile/units/'+name,'/etc/systemd/system/'+name);
   copy(b.root+'/linux/production-6518/profile/journal.conf','/etc/systemd/journald@la-plata-it-monitor-pilot.conf');
   const drop='/etc/systemd/system/systemd-journald@la-plata-it-monitor-pilot.service.d';if(!fs.existsSync(drop))fs.mkdirSync(drop,{mode:0o755});L.owned(drop,{directory:true});copy(b.root+'/linux/production-6518/profile/units/journal-dropin.conf',drop+'/10-monitor.conf');
   saveManifest(b);select(b.manifest.id);writeState({id:b.manifest.id,schemaHash:b.manifest.schemaHash,toolingHash:toolingHash(b.manifest),previous:null,stage:'6.5.18'});
   L.command('/usr/bin/systemctl',['daemon-reload']);
   return {...p,filesInstalled:true,configurationPending:true};
  }
  const old=state();if(fs.realpathSync(ROOT+'/current')!==ROOT+'/releases/'+old.id)throw Error('inconsistent_selector_state');if(old.stage!=='6.5.18'||old.schemaHash!==b.manifest.schemaHash||old.toolingHash!==toolingHash(b.manifest))throw Error('schema_or_policy_change_requires_separate_plan');
  const enabled=require('node:child_process').spawnSync('/usr/bin/systemctl',['is-enabled',UNIT],{encoding:'utf8'});if((enabled.stdout||'').trim()!=='disabled')throw Error('explicit_disabled_required');
  if(action==='rollback'){if(!old.previous)throw Error('no_previous');select(old.previous);writeState({...old,id:old.previous,previous:old.id});return {...p,selected:old.previous,started:false};}
  copy(b.root+'/release',ROOT+'/releases/'+b.manifest.id);saveManifest(b);select(b.manifest.id);writeState({...old,id:b.manifest.id,previous:old.id});return {...p,selected:b.manifest.id,started:false};
 }finally{fs.unlinkSync(lock);}
}
module.exports={main,plan,toolingHash};if(require.main===module)main(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('Despliegue no completado: revisar gates/colisiones. No iniciar ni limpiar parcialmente a la fuerza.');process.exitCode=1;});