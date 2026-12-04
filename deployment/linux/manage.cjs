const fs=require('node:fs'),path=require('node:path'),net=require('node:net');
const L=require('./lib.cjs');
function plan(action,bundle){if(!['plan','preflight','verify','install','update','rollback'].includes(action))L.fail();const checked=L.verifyBundle(bundle);return {action,id:checked.manifest.id,schemaHash:checked.manifest.schemaHash,service:L.UNIT,host:'127.0.0.1',port:8443,start:false,enable:false,migrate:false,nginxChanges:false,root:L.ROOT};}
function state(){L.adminFile(L.ROOT+'/deployment.json');const value=JSON.parse(fs.readFileSync(L.ROOT+'/deployment.json'));for(const entry of [value.current,value.previous].filter(Boolean))if(!/^\d{8}T\d{6}Z-[a-f0-9]{8}$/.test(entry.id)||!/^[a-f0-9]{64}$/.test(entry.schemaHash))L.fail();return value;}
function installed(entry){const dir=L.ROOT+'/releases/'+entry.id;L.owned(dir,{directory:true});const saved=JSON.parse(fs.readFileSync(dir+'/.linux-release.json'));if(saved.id!==entry.id||saved.schemaHash!==entry.schemaHash)L.fail();for(const item of saved.files){if(!/^release\/[A-Za-z0-9_@.+/=-]+$/.test(item.file)||item.file.split('/').includes('..'))L.fail();const f=dir+'/'+item.file.slice(8);L.owned(f);if(L.digest(fs.readFileSync(f))!==item.sha256)L.fail();}return dir;}
function freePort(){return new Promise((resolve,reject)=>{const socket=net.createConnection({host:'127.0.0.1',port:8443,timeout:1500});socket.on('connect',()=>{socket.destroy();reject(Error('Puerto ocupado'));});socket.on('error',e=>e.code==='ECONNREFUSED'?resolve():reject(Error('Puerto no comprobable')));socket.on('timeout',()=>{socket.destroy();reject(Error('Puerto no comprobable'));});});}
function copyRelease(bundle,manifest){const dir=L.ROOT+'/releases/'+manifest.id;L.noLinks(dir);if(fs.existsSync(dir))L.fail();fs.cpSync(bundle+'/release',dir,{recursive:true,errorOnExist:true,force:false});for(const f of L.list(dir)){fs.chownSync(f,0,0);fs.chmodSync(f,0o644);}const fix=p=>{fs.chownSync(p,0,0);fs.chmodSync(p,0o755);for(const e of fs.readdirSync(p,{withFileTypes:true}))if(e.isDirectory())fix(path.join(p,e.name));};fix(dir);fs.writeFileSync(dir+'/.linux-release.json',JSON.stringify({id:manifest.id,schemaHash:manifest.schemaHash,files:manifest.files.filter(f=>f.file.startsWith('release/'))}),{mode:0o644});return dir;}
function link(entry){const temp=L.ROOT+'/current.next';if(fs.existsSync(temp))L.fail();fs.symlinkSync('releases/'+entry.id,temp);fs.renameSync(temp,L.ROOT+'/current');}
async function main(args){const [action='plan',bundle=path.resolve(__dirname,'..'),...flags]=args;const proposal=plan(action,bundle);if(flags.some(f=>!['--apply','--confirm=PREPARE_LINUX_MONITOR'].includes(f)))L.fail();if(action==='plan'){console.log(JSON.stringify(proposal));return;}
 L.linux();const {root,manifest}=L.verifyBundle(bundle);for(const f of [root,...L.list(root)])L.owned(f);L.owned(fs.realpathSync('/usr/bin/node'));if(!/^v24\./.test(L.command('/usr/bin/node',['--version'])))L.fail();
 if(action==='verify'){const s=state();installed(s.current);console.log(JSON.stringify({verified:true,release:s.current.id}));return;}
 L.assertStopped();await freePort();const values=await L.configuration(root+'/release');await L.paused(root+'/release',values);
 if(action==='preflight'){console.log(JSON.stringify({preflight:true,...proposal}));return;}
 if(!flags.includes('--apply')||!flags.includes('--confirm=PREPARE_LINUX_MONITOR'))L.fail();
 const unit='/etc/systemd/system/'+L.UNIT,journal='/etc/systemd/journald@la-plata-it-monitor.conf';L.noLinks(unit);L.noLinks(journal);L.noLinks(L.ROOT);
 if(fs.existsSync(unit+'.d'))L.fail();
 const lock='/run/lock/la-plata-it-monitor.deploy';L.noLinks(lock);fs.mkdirSync(lock,{mode:0o700});
 try {
 let old;
 if(action==='install'){
  if(fs.existsSync(unit)||fs.existsSync(journal)||fs.existsSync(L.ROOT))L.fail();
  const existing=require('node:child_process').spawnSync('/usr/bin/getent',['passwd','laplata-monitor'],{encoding:'utf8'});if(existing.status!==2)L.fail();
  L.command('/usr/sbin/useradd',['--system','--user-group','--no-create-home','--home-dir','/nonexistent','--shell','/usr/sbin/nologin','laplata-monitor']);
  fs.mkdirSync(L.ROOT+'/releases',{recursive:true,mode:0o755});
 }else{
  old=state();if(old.current.schemaHash!==manifest.schemaHash)L.fail();installed(old.current);L.owned(unit);L.owned(journal);if(L.digest(fs.readFileSync(unit))!==old.unitSha||L.digest(fs.readFileSync(journal))!==old.journalSha)L.fail();
  if(L.digest(fs.readFileSync(root+'/linux/la-plata-it-monitor.service'))!==old.unitSha||L.digest(fs.readFileSync(root+'/linux/journald@la-plata-it-monitor.conf'))!==old.journalSha)L.fail();
  if(fs.readlinkSync(L.ROOT+'/current')!=='releases/'+old.current.id)L.fail();
 }
 const entry=action==='rollback'?old.previous:{id:manifest.id,schemaHash:manifest.schemaHash};if(!entry||entry.schemaHash!==manifest.schemaHash)L.fail();
 if(action==='rollback')installed(entry);else copyRelease(root,manifest);
 if(action==='install'){
  const gid=Number(L.command('/usr/bin/id',['-g','laplata-monitor']));fs.chownSync(L.PRIVATE,0,gid);fs.chmodSync(L.PRIVATE,0o750);for(const f of L.list(L.PRIVATE)){fs.chownSync(f,0,gid);fs.chmodSync(f,0o640);}
  fs.copyFileSync(root+'/linux/la-plata-it-monitor.service',unit,fs.constants.COPYFILE_EXCL);fs.chmodSync(unit,0o644);fs.copyFileSync(root+'/linux/journald@la-plata-it-monitor.conf',journal,fs.constants.COPYFILE_EXCL);fs.chmodSync(journal,0o644);
 }
 link(entry);
 L.atomic(L.ROOT+'/deployment.json',JSON.stringify({current:entry,previous:old?.current||null,unitSha:L.digest(fs.readFileSync(unit)),journalSha:L.digest(fs.readFileSync(journal)),at:new Date().toISOString()}));
 L.command('/usr/bin/systemd-analyze',['verify',unit]);L.command('/usr/bin/systemctl',['daemon-reload']);
 const audit=L.ROOT+'/deployment-audit.jsonl';if(fs.existsSync(audit))L.adminFile(audit);fs.appendFileSync(audit,JSON.stringify({at:new Date().toISOString(),action,release:entry.id,previous:old?.current?.id||null})+'\n',{mode:0o600});
 console.log(JSON.stringify({prepared:true,release:entry.id,serviceStarted:false,autostartEnabled:false,requiresManualHealthAndCutover:true}));
 } finally { fs.rmdirSync(lock); }
}
module.exports={plan,main};if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Operación Linux detenida. No iniciar el servicio ni forzar limpieza; revisar checklist.');process.exitCode=1;});
