// One-shot, read-only investigation. No database writes or raw response logging.
const fs=require('node:fs'),{createRequire}=require('node:module'),{pathToFileURL:url}=require('node:url');
(async()=>{
 const R=fs.realpathSync('/opt/la-plata-it-monitor-pilot/current'),T='/opt/la-plata-it-monitor-pilot/tools/production-6518',req=createRequire(T+'/entry.cjs'),D=req('./target-policy.cjs');
 const c=JSON.parse(fs.readFileSync('/etc/la-plata-it-monitor-pilot/private/pilot.json'));
 const env=await import(url(R+'/backend/src/windows-service/environment.js'));const values=await env.loadServiceEnvironment('/etc/la-plata-it-monitor-pilot/private/service.json',R);for(const k of env.serviceEnvironmentKeys)process.env[k]=values[k];
 const {Client}=createRequire(R+'/package.json')('pg'),db=new Client((await import(url(R+'/backend/src/config/env.js'))).getDatabaseConfig());await db.connect();let credentials;
 try{
  await db.query('BEGIN READ ONLY');
  const d=(await db.query("SELECT d.*,host(d.ip_address) AS ip_address FROM devices d JOIN branches b ON b.id=d.branch_id WHERE b.number=8 AND d.ip_address='172.168.108.8' AND d.lifecycle_status='active'")).rows[0];if(!d)throw Error('pilot_missing');
  if((await db.query("SELECT 1 FROM checks WHERE device_id=$1 AND details->>'category'='authentication' AND finished_at>now()-interval '15 minutes' LIMIT 1",[d.id])).rowCount)throw Error('authentication_cooldown');
  const lock=(await db.query("SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS acquired",['la-plata-isapi:'+d.id])).rows[0];if(!lock.acquired)throw Error('device_busy');
  const target=await (await import(url(R+'/backend/src/diagnostics/discovery-targets.js'))).authorizeRegisteredTarget(db,d,D.registeredTargets(c),D.discoveryTargets(c));await D.assertDatabaseTarget(db,target,c);
  if(target.ip!=='172.168.108.8'||target.protocol==='http'&&target.protection!=='approved_vpn')throw Error('protected_pilot_required');
  credentials=await (await import(url(R+'/backend/src/diagnostics/credentials.js'))).createCredentialStore(db).read(d,target);
  const ca=await (await import(url(R+'/backend/src/diagnostics/targets.js'))).targetCa(target);
  const digest=await import(url(R+'/backend/src/adapters/recorders/hikvision/digest.js'));
  const {XMLParser,XMLValidator}=createRequire(R+'/package.json')('fast-xml-parser');const parser=new XMLParser({ignoreAttributes:false,removeNSPrefix:true,processEntities:false,parseTagValue:false});
  const allow=new Set(['/ISAPI/System/time','/ISAPI/System/capabilities','/ISAPI/ContentMgmt/capabilities','/ISAPI/Event/capabilities','/ISAPI/ContentMgmt/logSearch','/ISAPI/ContentMgmt/logSearch/profile','/ISAPI/Event/triggers','/ISAPI/System/workingstatus']);let requests=0,stop=false;const deadline=Date.now()+60000;
  async function once(p,body,auth){if(!allow.has(p)||++requests>20||Date.now()>deadline)throw Error('query_limit');await D.assertDatabaseTarget(db,target,c);return new Promise((resolve,reject)=>{
   const r=require(target.protocol==='https'?'node:https':'node:http').request({hostname:target.ip,port:target.port,path:p,method:body?'POST':'GET',ca,rejectUnauthorized:true,agent:false,headers:{Connection:'close',Accept:'application/xml','Accept-Encoding':'identity',...(body?{'Content-Type':'application/xml','Content-Length':Buffer.byteLength(body)}:{}),...(auth?{Authorization:auth}:{})}},s=>{let size=0,chunks=[];s.on('data',b=>{size+=b.length;if(size>262144)r.destroy(Error('response_limit'));else chunks.push(b)});s.on('end',()=>resolve({status:s.statusCode,challenge:s.rawHeaders.flatMap((x,i,a)=>i%2===0&&x.toLowerCase()==='www-authenticate'?[a[i+1]]:[]),body:Buffer.concat(chunks).toString()}));});r.setTimeout(4000,()=>r.destroy(Error('timeout')));r.on('error',reject);r.end(body);
  });}
  async function send(p,body){let x=await once(p,body);if(x.status===401){const challenge=digest.selectDigestChallenge(x.challenge);if(!challenge)throw Error('digest_required');x=await once(p,body,digest.digestAuthorization(challenge,credentials,p,{method:body?'POST':'GET'}));}if([401,403].includes(x.status)){stop=true;throw Error('authentication_rejected');}let tree={};if(!/<!DOCTYPE|<!ENTITY/i.test(x.body)&&XMLValidator.validate(x.body)===true)tree=parser.parse(x.body);return {http:x.status,bytes:Buffer.byteLength(x.body),tree};}
  function safe(tree){const leaves=[];function walk(x,p='',depth=0){if(depth>12||leaves.length>=120)return;if(Array.isArray(x)){for(const y of x.slice(0,3))walk(y,p+'[]',depth+1);}else if(x&&typeof x==='object'){for(const[k,v]of Object.entries(x))walk(v,p? p+'.'+k:k,depth+1);}else if(/status|support|capabilit|log|metaId|eventType|dateTime|localTime|timeZone|numOfMatches|total|error|eventType|eventState|hdd|disk|search|metadata/i.test(p)&&!/uri|serial|user|address|password|host|email|content|description/i.test(p)){let v=String(x);if(v.length>160||/\d+\.\d+\.\d+\.\d+/.test(v))v='[redacted]';leaves.push({field:p,value:v});}}walk(tree);return {roots:Object.keys(tree),fields:leaves};}
  for(const p of ['/ISAPI/Event/triggers']){try{const x=await send(p);console.log(JSON.stringify({path:p,http:x.http,bytes:x.bytes,eventTypes:[...new Set((Array.isArray(x.tree.EventTriggerList?.EventTrigger)?x.tree.EventTriggerList.EventTrigger:[x.tree.EventTriggerList?.EventTrigger]).filter(Boolean).map(t=>t.eventType))]}));}catch(e){console.log(JSON.stringify({path:p,error:e.message}));}if(stop)return;}
  const {buildHddLogSearch}=await import(url(R+'/backend/src/adapters/recorders/hikvision/hdd-events.js'));const original=buildHddLogSearch();
  const variants=[];
  for(const[name,body]of variants){try{const x=await send('/ISAPI/ContentMgmt/logSearch',body);console.log(JSON.stringify({variant:name,http:x.http,bytes:x.bytes,...safe(x.tree)}));}catch(e){console.log(JSON.stringify({variant:name,error:e.message}));}if(stop)return;}
  console.log(JSON.stringify({requests,dbWrites:0,deviceWrites:0}));
 }finally{if(credentials){credentials.username='';credentials.password='';}await db.query('ROLLBACK').catch(()=>{});await db.end();}
})().catch(e=>{console.error(JSON.stringify({error:e.category||e.message}));process.exitCode=1;});
