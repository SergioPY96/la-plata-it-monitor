// Read-only, in-memory investigation. Never installs code or writes checks.
const fs=require('node:fs'),crypto=require('node:crypto'),{createRequire}=require('node:module'),{pathToFileURL:url}=require('node:url');
async function probe(candidate){
 const R=fs.realpathSync('/opt/la-plata-it-monitor-pilot/current'),T='/opt/la-plata-it-monitor-pilot/tools/production-6518',req=createRequire(T+'/entry.cjs');
 const c=JSON.parse(fs.readFileSync('/etc/la-plata-it-monitor-pilot/private/pilot.json'));
 const receiptFile='/run/la-plata-it-monitor-pilot/status.json',policy=JSON.parse(fs.readFileSync(T+'/profile/policy.json'));
 const stat=req('./profile/storage.cjs').securePath(receiptFile),receipt=JSON.parse(fs.readFileSync(receiptFile)),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
 if(receipt.ok!==true||Date.now()-stat.mtimeMs>policy.attestationMaxAgeSeconds*1000||stat.mtimeMs>Date.now()+1000||receipt.pilotPolicyHash!==hash(fs.readFileSync('/etc/la-plata-it-monitor-pilot/private/pilot.json'))||receipt.policySha256!==hash(fs.readFileSync(T+'/profile/policy.json')))throw Error('guard_receipt_invalid');
 const env=await import(url(R+'/backend/src/windows-service/environment.js')),values=await env.loadServiceEnvironment('/etc/la-plata-it-monitor-pilot/private/service.json',R),P=req('./target-policy.cjs'),M=req('./managed.cjs');
 M.environment(values,c);for(const key of env.serviceEnvironmentKeys)process.env[key]=values[key];
 const {Client}=createRequire(R+'/package.json')('pg'),db=new Client((await import(url(R+'/backend/src/config/env.js'))).getDatabaseConfig());await db.connect();let credentials;
 const attempts=[];
 try{
  await db.query('BEGIN READ ONLY');
  const d=(await db.query("SELECT d.*,host(d.ip_address) AS ip_address FROM devices d JOIN branches b ON b.id=d.branch_id WHERE b.number=38 AND d.ip_address='172.168.138.8' AND d.lifecycle_status='active'")).rows[0];if(!d)throw Error('pilot_missing');
  if((await db.query("SELECT 1 FROM checks WHERE device_id=$1 AND details->>'category'='authentication' AND finished_at>now()-interval '15 minutes' LIMIT 1",[d.id])).rowCount)throw Error('authentication_cooldown');
  if(!(await db.query("SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS acquired",['la-plata-isapi:'+d.id])).rows[0].acquired)throw Error('device_busy');
  let slot=false;for(let n=1;n<=2;n++)if((await db.query('SELECT pg_try_advisory_lock(724105,$1::int) acquired',[n])).rows[0].acquired){slot=true;break;}if(!slot)throw Error('capacity_busy');
  const target=await (await import(url(R+'/backend/src/diagnostics/discovery-targets.js'))).authorizeRegisteredTarget(db,d,P.registeredTargets(c),P.discoveryTargets(c));await P.assertDatabaseTarget(db,target,c);
  if(target.ip!=='172.168.138.8'||target.protocol==='http'&&target.protection!=='approved_vpn')throw Error('protected_target_required');
  credentials=await (await import(url(R+'/backend/src/diagnostics/credentials.js'))).createCredentialStore(db).read(d,target);
  const ca=await (await import(url(R+'/backend/src/diagnostics/targets.js'))).targetCa(target),base=R+'/backend/src/adapters/recorders/hikvision/';
  const load=async(name)=>{if(!candidate?.[name])return import(url(base+name+'.js'));let source=candidate[name];source=source.replace("import { XMLParser, XMLValidator } from 'fast-xml-parser';",'import fxp from '+JSON.stringify(url(createRequire(R+'/package.json').resolve('fast-xml-parser')).href)+';const {XMLParser,XMLValidator}=fxp;');
   for(const dep of ['parse','transport','recording-technical','digest'])if(source.includes("'./"+dep+".js'")){const replacement=candidate[dep]?await moduleUrl(dep):url(base+dep+'.js').href;source=source.replaceAll("'./"+dep+".js'",JSON.stringify(replacement));}
   source=source.replaceAll("'../../../diagnostics/errors.js'",JSON.stringify(url(R+'/backend/src/diagnostics/errors.js').href));return import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  };
  const urls={};async function moduleUrl(name){if(urls[name])return urls[name];let source=candidate[name];source=source.replace("import { XMLParser, XMLValidator } from 'fast-xml-parser';",'import fxp from '+JSON.stringify(url(createRequire(R+'/package.json').resolve('fast-xml-parser')).href)+';const {XMLParser,XMLValidator}=fxp;');for(const dep of ['parse','recording-technical','digest'])if(source.includes("'./"+dep+".js'"))source=source.replaceAll("'./"+dep+".js'",JSON.stringify(candidate[dep]?await moduleUrl(dep):url(base+dep+'.js').href));source=source.replaceAll("'../../../diagnostics/errors.js'",JSON.stringify(url(R+'/backend/src/diagnostics/errors.js').href));return urls[name]='data:text/javascript;base64,'+Buffer.from(source).toString('base64');}
  const signal=AbortSignal.timeout(20000),factory=(await load('transport')).createIsapiTransport,inner=M.transportFactory(factory,()=>c)(target,credentials,{ca,signal,logicalTimeoutMs:2400},db);
  const technical=await import(url(base+'recording-technical.js'));
  const cached=new Map();
  const transport={async get(path){const started=Date.now();try{const r=await inner.get(path);cached.set(path,r);attempts.push({path,http_status:r.http_status,authenticated:r.authenticated,duration_ms:Date.now()-started,category:'normal'});return r;}catch(e){attempts.push({path,duration_ms:Date.now()-started,category:e.category||'security',http_status:technical.recordingErrorTechnical(e)?.http_status});throw e;}}};
  let result,error;try{result=await (await load('discovery')).detectHikvision({transport,signal,credentials});}catch(e){error={category:e.category||'security',stage:e.stage||null};}
  let streaming,fallbackReplay;
  if(candidate&&!error){
   const path='/ISAPI/Streaming/channels',response=await transport.get(path),parser=await load('parse'),data=parser.parsePayload(response.body),items=data.StreamingChannelList?.StreamingChannel;
   streaming={http_status:response.http_status,streams:(Array.isArray(items)?items:[items]).map(x=>({id:x?.id,input:x?.Video?.videoInputChannelID})),channels:parser.streamingChannels(data)};
   const {DiagnosticError}=await import(url(R+'/backend/src/diagnostics/errors.js'));
   fallbackReplay=await (await load('discovery')).detectHikvision({credentials,transport:{async get(path){if(['/ISAPI/System/workingstatus/chanStatus?format=json','/ISAPI/System/Video/inputs/channels'].includes(path))throw new DiagnosticError('unsupported','Replayed unsupported endpoint.');if(!cached.has(path))throw Error('uncached_query');return cached.get(path);}}});
  }
  console.log(JSON.stringify({at:new Date().toISOString(),candidate:!!candidate,installedFilesChanged:false,dbWrites:0,deviceWrites:0,serviceCgroup:false,guardianReceiptChecked:true,error,result,streaming,fallbackReplay,attempts}));
 }finally{if(credentials){credentials.username='';credentials.password='';}await db.query('ROLLBACK').catch(()=>{});await db.end();}
}
