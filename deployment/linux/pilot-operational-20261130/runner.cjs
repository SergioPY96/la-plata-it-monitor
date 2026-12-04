const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const CODE='/opt/la-plata-it-monitor-pilot/observer-0103',CONF='/etc/la-plata-it-monitor-pilot/observer-0103',DATA='/var/lib/la-plata-it-monitor-pilot/observer-0103';
const ROOT='/opt/la-plata-it-monitor-pilot',PRIVATE='/etc/la-plata-it-monitor-pilot/private',ADMIN='/etc/la-plata-it-monitor-pilot/admin';
const mode=process.argv[2];if(process.platform!=='linux'||process.getuid()!==0||!/^v24\./.test(process.version)||!['--once','--check','--activate'].includes(mode))throw Error('explicit_root_node24_required');
process.umask(0o077);
if(mode==='--activate'&&process.argv[3]!=='--confirm=ACTIVATE_PILOT_0103_24H')throw Error('activation_confirmation_required');
function secure(file){for(let p=path.resolve(file);;p=path.dirname(p)){const s=fs.lstatSync(p);if(s.isSymbolicLink()||s.uid!==0||s.mode&0o022)throw Error('unprotected_observer_file');if(path.dirname(p)===p)break;}return file;}
const json=f=>JSON.parse(fs.readFileSync(secure(f),'utf8')),hash=f=>crypto.createHash('sha256').update(fs.readFileSync(secure(f))).digest('hex');
const manifest=json(CODE+'/INTEGRITY.json');for(const row of manifest.files){if(!/^[a-zA-Z0-9_.-]+$/.test(row.file)||hash(CODE+'/'+row.file)!==row.sha256)throw Error('observer_integrity');}
if(hash(CONF+'/PLAN.json')!==manifest.planSha256)throw Error('observer_plan_changed');
function run(exe,args,env={},timeout=15000){const r=cp.spawnSync(exe,args,{encoding:'utf8',timeout,maxBuffer:2000000,env:{PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LANG:'C.UTF-8',...env}});if(r.error||r.status!==0)throw Error('observer_dependency_unavailable');return r.stdout.trim();}
secure(DATA);const observerLock=DATA+'/observer.lock';if(fs.existsSync(observerLock))secure(observerLock);
if(!process.env.LAPLATA_OBSERVER_LOCKED){const r=cp.spawnSync('/usr/bin/flock',['-n','-E','75',observerLock,'/usr/bin/env','LAPLATA_OBSERVER_LOCKED=1',process.execPath,__filename,...process.argv.slice(2)],{stdio:'inherit',env:{PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LANG:'C.UTF-8'}});if(r.status===75&&mode==='--once'){console.log('{"event":"observer_overlap_skipped","freshSample":false}');process.exit(0);}process.exit(r.status??1);}
const plan=json(CONF+'/PLAN.json'),ops=require(CODE+'/ops.cjs'),core=require(CODE+'/observer.cjs'),api=require(CODE+'/pilot-api.cjs'),store=require(CODE+'/atomic-store.cjs').atomicStore(DATA);
const originalWrite=store.write;store.write=async s=>{await originalWrite(s);if(mode==='--activate'&&s.phase==='activating'&&!fs.existsSync(CONF+'/ACTIVATED.json')){fs.writeFileSync(CONF+'/ACTIVATED.json',JSON.stringify({start:s.start,end:s.end,release:plan.expectedRelease})+'\n',{mode:0o600});run('/usr/bin/systemctl',['enable','--now','la-plata-monitor-pilot-0103-observer.timer']);}};
function write(name,value){const f=DATA+'/'+name,tmp=f+'.next';const fd=fs.openSync(tmp,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(value)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(tmp,f);}
const installedRelease=()=>json(ROOT+'/deployment.json').id;
function token(){const s=fs.statSync(secure(ADMIN+'/operator.json'));if(s.mode&0o077)throw Error('operator_permissions');const v=json(ADMIN+'/operator.json').token;if(!/^[A-Za-z0-9_-]{43,128}$/.test(v))throw Error('operator_credential_unavailable');return v;}
function readSql(sql){const r=cp.spawnSync('/usr/bin/psql',['-XqAt','-w','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',timeout:15000,maxBuffer:2000000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8',PGHOST:'127.0.0.1',PGPORT:'5432',PGDATABASE:'laplata_monitor_pilot',PGUSER:'lp_monitor_pilot_backup',PGPASSFILE:secure(ADMIN+'/backup.pgpass')}});if(r.error||r.status!==0)throw Error('readonly_postgres_unavailable');return JSON.parse(r.stdout.trim());}
async function main(){
 const state=await store.read();if(mode==='--once'&&state.phase==='prepared'){console.log(JSON.stringify({phase:'prepared',pilotActivated:false,requests:0}));return;}
 if(mode==='--once'&&state.phase==='observing'&&Date.now()-(state.lastAt||0)<50000){console.log('{"event":"observer_rate_limited","freshSample":false}');return;}
 const approval=json(CONF+'/APPROVAL.json');const canActivate=approval.approved===true&&(mode==='--activate'||state.phase==='activating');
 const request=ops.transport({origin:'https://10.0.111.140:9443/',ca:fs.readFileSync(secure(PRIVATE+'/backend-ca.pem')),token,canActivate});
 async function host(){
  const guard=json('/run/la-plata-it-monitor-pilot/status.json');const fresh=Date.now()-Date.parse(guard.at);let memoryBytes=null,cpuFractionOfCore=null;
  const cg=run('/usr/bin/systemctl',['show','la-plata-it-monitor-pilot.service','-p','ControlGroup','--value']);if(!/^\/[-a-zA-Z0-9_.\/]+$/.test(cg)||cg.includes('..'))throw Error('invalid_cgroup');
  const base='/sys/fs/cgroup'+cg;memoryBytes=Number(fs.readFileSync(base+'/memory.current','utf8'));const usage=Number(/^usage_usec (\d+)/m.exec(fs.readFileSync(base+'/cpu.stat','utf8'))?.[1]);const at=Date.now();
  if(fs.existsSync(DATA+'/RESOURCE.json')){const previous=json(DATA+'/RESOURCE.json');if(usage>=previous.usage&&at>previous.at&&at-previous.at<120000)cpuFractionOfCore=(usage-previous.usage)/((at-previous.at)*1000);}
  write('RESOURCE.json',{usage,at});return{guardianOk:guard.ok===true&&fresh>=0&&fresh<=240000,memoryBytes,cpuFractionOfCore};
 }
 const notify=async event=>{const value={at:new Date().toISOString(),event:event.event||'operator_required',device_id:event.device_id||null,action:'operator_review_required'};write('OPERATOR-REQUIRED.json',value);console.error(JSON.stringify(value));};
 if(mode==='--check'){
  if(installedRelease()!==plan.expectedRelease)throw Error('release_changed');const access=await request('GET','/api/inventory/access',{});if(access.status!==200||!access.body.authenticated)throw Error('administrative_authorization_unavailable');
  for(const id of ['5','11']){const c=api.createPilotIntervalClient({request});if((await c.read(id)).interval_seconds!==900)throw Error('expected_900');}
  const raw=readSql(ops.query(Date.now()-3600000,Date.now()));if(raw.identity.role!=='lp_monitor_pilot_backup'||raw.identity.superuser||raw.identity.readonly!=='on')throw Error('readonly_identity');if(!(await host()).guardianOk)throw Error('guardian_not_ready');
  console.log(JSON.stringify({checked:true,writeRequests:0,pilotActivated:false,phase:state.phase,role:raw.identity.role}));return;
 }
 if(mode==='--once'&&!fs.existsSync(CONF+'/ACTIVATED.json'))throw Error('activation_marker_missing');
 if(state.phase==='observing'&&(!approval.approved||opsHash(approval)!==state.approvalHash)){state.phase='rollback_pending';state.reason='pilot_approval_revoked';await store.write(state);}
 const runtime=ops.createRuntime({store,request,readSql,host,installedRelease,notify,plan,core,api});
 const result=await runtime.step({approval,activate:mode==='--activate'});
 if(mode==='--activate'&&result.phase==='observing'){const f=CONF+'/ACTIVATED.json';if(!fs.existsSync(f))fs.writeFileSync(f,JSON.stringify({start:result.start,end:result.end,reference:approval.reference})+'\n',{mode:0o600});}
 console.log(JSON.stringify({phase:result.phase,observationComplete:result.observationComplete===true,pilotActivated:result.phase==='observing'}));
 if(result.phase==='blocked_requires_operator'){await notify({event:'pilot_blocked'});process.exitCode=2;}
 if(['completed_restored','blocked_requires_operator'].includes(result.phase))run('/usr/bin/systemctl',['stop','la-plata-monitor-pilot-0103-observer.timer']);
}
const opsHash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
main().catch(e=>{console.error(JSON.stringify({event:'observer_failed',reason:e.message}));process.exitCode=1;});
