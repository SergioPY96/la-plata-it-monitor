// Executed in memory with candidate sources. Does not install or modify server files.
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),{createRequire}=require('node:module'),{pathToFileURL:url}=require('node:url');
let validationStep='initial';
async function validate(candidate){
 const R=fs.realpathSync('/opt/la-plata-it-monitor-pilot/current'),T='/opt/la-plata-it-monitor-pilot/tools/production-6518',nativeRequire=createRequire(T+'/entry.cjs');
 const c=JSON.parse(fs.readFileSync('/etc/la-plata-it-monitor-pilot/private/pilot.json'));
 validationStep='guard';
 // A standalone probe cannot claim the running service's own cgroup attestation.
 const stateFile='/run/la-plata-it-monitor-pilot/status.json',guardPolicy=JSON.parse(fs.readFileSync(T+'/profile/policy.json'));
 const stat=nativeRequire('./profile/storage.cjs').securePath(stateFile),receipt=JSON.parse(fs.readFileSync(stateFile));
 const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
 if(receipt.ok!==true||Date.now()-stat.mtimeMs>guardPolicy.attestationMaxAgeSeconds*1000||stat.mtimeMs>Date.now()+1000||receipt.pilotPolicyHash!==digest(fs.readFileSync('/etc/la-plata-it-monitor-pilot/private/pilot.json'))||receipt.policySha256!==digest(fs.readFileSync(T+'/profile/policy.json')))throw Error('guard_receipt_invalid');
 if(require('node:child_process').execFileSync('/usr/bin/systemctl',['is-active','la-plata-it-monitor-pilot.service'],{encoding:'utf8'}).trim()!=='active')throw Error('backend_not_active');
 validationStep='policy_source';
 const policyContext={module:{exports:{}},Buffer,require:nativeRequire};vm.runInNewContext(candidate.policy,policyContext);const P=policyContext.module.exports;
 validationStep='managed_source';
 const managedContext={module:{exports:{}},Buffer,require:id=>id==='./target-policy.cjs'?P:nativeRequire(id)};vm.runInNewContext(candidate.managed,managedContext);const M=managedContext.module.exports;
 validationStep='environment';
 const env=await import(url(R+'/backend/src/windows-service/environment.js'));const values=await env.loadServiceEnvironment('/etc/la-plata-it-monitor-pilot/private/service.json',R);M.environment(values,c);for(const k of env.serviceEnvironmentKeys)process.env[k]=values[k];
 validationStep='database_connect';
 const {Client}=createRequire(R+'/package.json')('pg'),db=new Client((await import(url(R+'/backend/src/config/env.js'))).getDatabaseConfig());await db.connect();let credentials;
 const hash=s=>crypto.createHash('sha256').update(s).digest('hex');const results=[];
 try{
 validationStep='database_read_only';
  await db.query('BEGIN READ ONLY');
  const d=(await db.query("SELECT d.*,host(d.ip_address) AS ip_address FROM devices d JOIN branches b ON b.id=d.branch_id WHERE b.number=8 AND d.ip_address='172.168.108.8' AND d.lifecycle_status='active'")).rows[0];if(!d)throw Error('pilot_missing');
  if((await db.query("SELECT 1 FROM checks WHERE device_id=$1 AND details->>'category'='authentication' AND finished_at>now()-interval '15 minutes' LIMIT 1",[d.id])).rowCount)throw Error('authentication_cooldown');
  if(!(await db.query("SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS acquired",['la-plata-isapi:'+d.id])).rows[0].acquired)throw Error('device_busy');
 validationStep='target_authorization';
  const target=await (await import(url(R+'/backend/src/diagnostics/discovery-targets.js'))).authorizeRegisteredTarget(db,d,P.registeredTargets(c),P.discoveryTargets(c));await P.assertDatabaseTarget(db,target,c);
  if(target.ip!=='172.168.108.8'||target.protocol==='http'&&target.protection!=='approved_vpn')throw Error('protected_pilot_required');
 validationStep='credentials';
  credentials=await (await import(url(R+'/backend/src/diagnostics/credentials.js'))).createCredentialStore(db).read(d,target);
  const ca=await (await import(url(R+'/backend/src/diagnostics/targets.js'))).targetCa(target),{createIsapiTransport}=await import(url(R+'/backend/src/adapters/recorders/hikvision/transport.js'));
 validationStep='protected_factory';
  const signal=AbortSignal.timeout(30000);const transport=M.transportFactory(createIsapiTransport,()=>c)(target,credentials,{ca,timeoutMs:4000,signal},db);
 validationStep='parser_import';
  const source=candidate.hdd.replace("'./parse.js'",JSON.stringify(url(R+'/backend/src/adapters/recorders/hikvision/parse.js').href)).replace("'../../../diagnostics/errors.js'",JSON.stringify(url(R+'/backend/src/diagnostics/errors.js').href));
  const hdd=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const {parsePayload}=await import(url(R+'/backend/src/adapters/recorders/hikvision/parse.js'));
 validationStep='device_info';
  const info=parsePayload((await transport.get('/ISAPI/System/deviceInfo')).body).DeviceInfo;
 validationStep='device_clock';
  const clock=parsePayload((await transport.get('/ISAPI/System/time')).body).Time;
 validationStep='historical_search';
  const now=new Date('2026-11-10T13:22:17-03:00');let queries=0;
  for(const scope of ['all_event_window','exceptions_event_window']){
   const lookback=4*60000;
   const body=hdd.buildHddLogSearch({now,lookbackMs:lookback}).replace('<metaId>log.std-cgi.com</metaId>',scope==='all_event_window'?'<metaId>log.std-cgi.com</metaId>':scope==='exceptions_event_window'?'<metaId>log.std-cgi.com/Exception</metaId>':'<metaId>log.hikvision.com/Exception/hdError</metaId>');
   queries++;let response;try{response=await transport.searchLogs(body);}catch(e){results.push({scope,error:e.category||'configuration'});if(e.category==='authentication')break;continue;}
   const data=parsePayload(response.body,{search:true}),root=data.CMSearchResult||{};
   let parsed;try{parsed=hdd.parseHddLogResult(data);}catch(e){parsed={state:'unverified',complete:false,reason:e.category||'invalid_response'};}
   const raw=root.matchList?.searchMatchItem,items=raw?(Array.isArray(raw)?raw:[raw]):[];
   results.push({scope,window:{start:new Date(now-lookback).toISOString(),end:now.toISOString()},http:response.http_status,authenticated:response.authenticated===true,responseStatus:root.responseStatusStrg,parsed,descriptors:items.slice(0,100).map(x=>{const e=x.logDescriptor||{};return {metaId:e.metaId,StartDateTime:e.StartDateTime,localId:e.localId};})});
  }
  validationStep='live_stream';
  await P.assertDatabaseTarget(db,target,c);
  const {spawnSync}=require('node:child_process');
  const quote=x=>{if(/[\r\n\x00]/.test(x))throw Error('unsafe_curl_config');return '\"'+x.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'\"';};
  const streamPath='/ISAPI/Event/notification/alertStream';
  const config=['url = '+quote(target.protocol+'://'+target.ip+':'+target.port+streamPath),'user = '+quote(credentials.username+':'+credentials.password),'digest','request = "GET"','connect-timeout = 4','max-time = 15','max-redirs = 0','retry = 0','silent','show-error','include','proxy = ""','header = "Accept: multipart/mixed, application/xml"','write-out = "\\nAUDIT_HTTP:%{http_code}\\n"',...(target.caFile?['cacert = '+quote(target.caFile)]:[])].join('\n')+'\n';
  const stream=spawnSync('/usr/bin/curl',['--disable','--config','-'],{input:config,encoding:'utf8',maxBuffer:262144,timeout:20000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
  const output=stream.stdout||'',statuses=[...output.matchAll(/^HTTP\/\S+\s+(\d{3})/gm)].map(m=>Number(m[1]));
  const blocks=output.match(/<EventNotificationAlert[\s\S]*?<\/EventNotificationAlert>/g)||[];const observed=[];
  for(const block of blocks.slice(0,20)){try{const e=parsePayload(block).EventNotificationAlert;if(e)observed.push({eventType:e.eventType,eventState:e.eventState,dateTime:e.dateTime});}catch{}}
  const live={path:streamPath,curlExit:stream.status,errorCode:stream.error?.code||null,httpStatuses:statuses,receivedBytes:Buffer.byteLength(output),xmlAlerts:blocks.length,events:observed,secondsLimit:15,persistentSubscription:false,verdict:statuses.includes(200)&&blocks.length?'stream_received_hdd_unconfirmed':'unverified'};
  console.log(JSON.stringify({at:new Date().toISOString(),execution:'candidate_sources_in_memory_only',installedToolsChanged:false,dbWrites:0,deviceWrites:0,guardAttestationChecked:false,guardianReceiptChecked:true,testProcessInServiceCgroup:false,fullCandidateAuthorizationChecks:true,protectedSearchLogs:typeof transport.searchLogs==='function',node:process.version,model:info.model,firmware:info.firmwareVersion,firmwareDate:info.firmwareReleasedDate,dvrClock:{localTime:clock.localTime,timeZone:clock.timeZone},candidateHashes:{policy:hash(candidate.policy),managed:hash(candidate.managed),hdd:hash(candidate.hdd)},logQueries:queries,ivmsReference:{localTime:"2026-11-10T13:20:17-03:00",origin:"Event Center / Encoding Device:08",event:"HDD Read And Write Error Start",historicalLogOrigin:false},live,results}));
 }finally{if(credentials){credentials.username='';credentials.password='';}await db.query('ROLLBACK').catch(()=>{});await db.end();}
}
