import {observeClock,clockTargetSignature,CLOCK_INTERVAL_SECONDS} from './clock.js';
import {saveClockObservation} from './clock-store.js';
import {serverClockReference} from '../monitoring/server-clock.js';
import {recordingHealth,recordingPolicySignature} from './recording-health.js';
import {createDvrOverview} from './overview.js';
import { automaticPermit,monitoringSecurityCheck } from '../monitoring/control.js';
import { evaluateAutomaticIncidents } from '../incidents/evaluate.js';
import { authorizeRegisteredTarget,configuredDiscoveryTargets } from './discovery-targets.js';
import { runRecordingVerification,recordingPeriod } from '../adapters/recorders/hikvision/recordings.js';
import { createHash } from 'node:crypto';
import { createCredentialStore,credentialInput } from './credentials.js';
import { configuredTargets,targetCa,targetIdentity } from './targets.js';
import { DiagnosticError } from './errors.js';
import { createIsapiTransport } from '../adapters/recorders/hikvision/transport.js';
import { runHikvisionDiagnostic } from '../adapters/recorders/hikvision/index.js';
import {createChannelEvidenceStore} from './channel-evidence.js';
import {channelListPilotAllowed} from './channel-list-pilot.js';
import {authenticationBinding,authenticationCooldown} from './authentication-cooldown.js';
import {requestTrace} from './request-trace.js';
const signature=target=>createHash('sha256').update(targetIdentity(target)).digest('hex');
const same=(a,b)=>['ip_address','port','protocol','device_type','manufacturer','branch_id'].every(key=>String(a[key])===String(b[key]));
export function createDiagnosticService(database,{targets=configuredTargets,discoveryTargets=configuredDiscoveryTargets,credentialStore=createCredentialStore(database),transportFactory=createIsapiTransport,runAdapter=runHikvisionDiagnostic,deadlineMs=20000,runRecordingAdapter=runRecordingVerification,recordingDeadlineMs=60000,clockReference=serverClockReference,securityCheck=monitoringSecurityCheck,permissionCheck=async()=>{},channelEvidenceStore=createChannelEvidenceStore()}={}) {
  async function device(client,id,lock=false) {
    const {rows}=await client.query('SELECT id,branch_id,device_type,manufacturer,model,firmware_version,serial_number,capabilities,host(ip_address) AS ip_address,port,protocol,channel_capacity,lifecycle_status,adapter_key,(SELECT number FROM branches WHERE id=devices.branch_id) AS branch_number FROM devices WHERE id=$1'+(lock?' FOR UPDATE':''),[id]);
    if(!rows[0])throw new DiagnosticError('configuration','Dispositivo no encontrado.',404);return rows[0];
  }
  async function locked(id,capacity,work) {
    const client=await database.connect();let deviceLocked=false,slot=null,broken;
    const lost=()=>{broken=new Error('Database session unavailable');};client.on?.('error',lost);
    const key='la-plata-isapi:'+id;
    try{
      deviceLocked=(await client.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS acquired',[key])).rows[0].acquired;
      if(!deviceLocked)throw new DiagnosticError('busy','Ya hay una operación administrativa o verificación en curso en este equipo.',409);
      if(capacity){
        for(let n=1;n<=2;n++)if((await client.query('SELECT pg_try_advisory_lock(724105,$1::int) AS acquired',[n])).rows[0].acquired){slot=n;break;}
        if(slot===null)throw new DiagnosticError('busy','Hay dos verificaciones en curso. Intente nuevamente al finalizar.',429);
      }
      return await work(client);
    }finally{
      try{if(slot!==null)await client.query('SELECT pg_advisory_unlock(724105,$1::int)',[slot]);if(deviceLocked)await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[key]);}
      catch{broken=new Error('Database session unavailable');}
      client.removeListener?.('error',lost);client.release(broken||(client.destroyOnRelease?new Error('Database rollback unavailable'):undefined));
    }
  }
  const overview=createDvrOverview(database,{authorize:async(client,d)=>{const t=await authorizeRegisteredTarget(client,d,targets(),discoveryTargets());await permissionCheck(client,t);return t;},validateCredentials:async(client,d,target)=>{const value=await credentialStore.read(d,target,client);value.username='';value.password='';await targetCa(target);return true;}});
  return {
    channelEvidence:(deviceId,pagination)=>channelEvidenceStore.list(deviceId,pagination),
    closeChannelEvidence:()=>channelEvidenceStore.close(),
    overview,
    runClock(id,{claimToken,signal:externalSignal}={}){return locked(id,true,async client=>{
      await securityCheck();if(!await automaticPermit(client,id,claimToken)||externalSignal?.aborted)throw new DiagnosticError('interrupted','Monitoreo de hora no autorizado.',409);
      const job=(await client.query("SELECT claimed_kind FROM device_monitoring WHERE device_id=$1 AND claim_token=$2",[id,claimToken])).rows[0];if(job?.claimed_kind!=='clock')throw new DiagnosticError('interrupted','Reclamo de hora no válido.',409);
      const d=await device(client,id);let credentials,target,result,binding;const trace=requestTrace(),started=new Date(),signal=AbortSignal.any([AbortSignal.timeout(10000),...(externalSignal?[externalSignal]:[])]);
      const ref=await clockReference();
      try{
        if(d.device_type!=='dvr'||!/hikvision/i.test(d.manufacturer||''))result={state:'unverifiable',reason:'unsupported'};
        else if(!ref.synchronized)result={state:'unverifiable',reason:'server_not_synchronized'};
        else{
          target=await authorizeRegisteredTarget(client,d,targets(),discoveryTargets());await permissionCheck(client,target);
          binding=await authenticationBinding(client,id,signature(target));
          const rejected=await authenticationCooldown(client,id,binding,[signature(target),clockTargetSignature(d)]);
          if(rejected)result={state:'unverifiable',...rejected,category:'authentication',attempt_kind:'skipped'};
          else{
            credentials=await credentialStore.read(d,target,client);const ca=await targetCa(target);
            result=await observeClock({reference:async()=>ref,getTime:async path=>{
              await securityCheck();if(!await automaticPermit(client,id,claimToken)||signal.aborted)throw new DiagnosticError('interrupted','Verificación interrumpida.',409);
              const current=await device(client,id);if(!same(current,d))throw new DiagnosticError('interrupted','Destino modificado.',409);
              await permissionCheck(client,await authorizeRegisteredTarget(client,current,targets(),discoveryTargets()));
              return trace.call(transportFactory(target,credentials,{ca,signal,onRequest:trace.onRequest},client),'get',path);
            }});
          }
        }
      }catch(error){result={state:'unverifiable',reason:['authentication','tls','timeout','no_connection','unsupported'].includes(error.category)?error.category:'configuration',category:error.category==='authentication'?'authentication':'unverifiable'};}
      finally{if(credentials){credentials.username='';credentials.password='';}}
      const finished=new Date();result={version:1,kind:'clock',source:'automatic',interval_seconds:CLOCK_INTERVAL_SECONDS,server_reference:ref,...result};
      if(!await automaticPermit(client,id,claimToken)||externalSignal?.aborted||!same(await device(client,id),d))result={version:1,kind:'clock',source:'automatic',interval_seconds:CLOCK_INTERVAL_SECONDS,state:'unverifiable',reason:'interrupted',category:'interrupted',server_reference:ref};
      result.category=result.category||(result.state==='verified'?'normal':'unverifiable');result.status=result.state==='verified'?(result.observed_level==='normal'?'ok':'warning'):'unknown';
      const targetSignature=clockTargetSignature(d);result.target_signature=targetSignature;
      Object.assign(result,trace.details(),{monitoring_claim_token:claimToken,authentication_binding:binding?.key,
        attempt_kind:result.reason==='authentication_cooldown'?'skipped':trace.details().real_device_query===false?'not_executed':'attempted'});
      await client.query('BEGIN');try{
        await client.query('SELECT id FROM devices WHERE id=$1 FOR UPDATE',[id]);
        const check=(await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,'automatic_clock','hikvision_isapi',$2,$3,$4,$5,$6) RETURNING *",[id,result.status,started,finished,Math.max(0,finished-started),result])).rows[0];
        await saveClockObservation(client,check,targetSignature);await client.query('COMMIT');return {check};
      }catch(error){await client.query('ROLLBACK').catch(()=>{client.destroyOnRelease=true;});throw error;}
    });},
    configureCredentials(id,body){
      const input=credentialInput(body);
      return locked(id,false,async client=>{
        await client.query('BEGIN');
        try{const d=await device(client,id,true),target=await authorizeRegisteredTarget(client,d,targets(),discoveryTargets());await permissionCheck(client,target);const result=await credentialStore.save(d,target,input,client);await client.query('COMMIT');return result;}
        catch(error){await client.query('ROLLBACK').catch(()=>{client.destroyOnRelease=true;});throw error;}
      });
    },
    validateMonitoring(id){return locked(id,false,async client=>{
      const d=await device(client,id);
      if(d.lifecycle_status!=='active'||d.device_type!=='dvr'||!/hikvision/i.test(d.manufacturer||''))throw new DiagnosticError('configuration','Solo se admiten DVR Hikvision activos.',409);
      const target=await authorizeRegisteredTarget(client,d,targets(),discoveryTargets());
      await permissionCheck(client,target);await credentialStore.read(d,target,client);await targetCa(target);return {valid:true};
    });},
    run(id,{source='manual',claimToken,signal:externalSignal}={}){
      if(!['manual','automatic'].includes(source))throw new DiagnosticError('configuration','Origen de verificación no válido.');
      return locked(id,true,async client=>{
      if(source==='automatic'){
        await securityCheck();
        const eligible=await automaticPermit(client,id,claimToken);
        if(!eligible||externalSignal?.aborted)throw new DiagnosticError('configuration','La verificación automática ya no está habilitada.',409);
      }
      const d=await device(client,id),target=await authorizeRegisteredTarget(client,d,targets(),discoveryTargets());
      await permissionCheck(client,target);const credentials=await credentialStore.read(d,target,client),ca=await targetCa(target);
      const credentialRevision=(await client.query('SELECT xmin::text AS revision FROM device_credentials WHERE device_id=$1',[id])).rows[0]?.revision||null;
      const authBinding=await authenticationBinding(client,id,signature(target)),trace=requestTrace();
      const cacheBinding=createHash('sha256').update(JSON.stringify([signature(target),target,d.manufacturer,d.model,d.firmware_version,d.serial_number,credentialRevision,ca||null])).digest('hex');
      const started=new Date(),startedMono=performance.now();
      const inserted=await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,details) VALUES($1,$4,'hikvision_isapi','unknown',$2,$3) RETURNING id",[id,started,{version:1,source,in_progress:true,target_signature:signature(target)},source==='automatic'?'automatic_isapi':'manual_isapi']);
      const checkId=inserted.rows[0].id,abort=new AbortController(),signal=AbortSignal.any([abort.signal,AbortSignal.timeout(Math.min(deadlineMs,20000)),...(externalSignal?[externalSignal]:[])]);
      const evidenceSecrets=source==='automatic'&&channelEvidenceStore.active()?new Set([credentials.username,credentials.password]):null;
      const evidenceSink=evidenceSecrets?event=>channelEvidenceStore.record(id,{...event,model:event.model||d.model,firmware:event.firmware||d.firmware_version,profile_source:event.model?event.profile_source:'inventory'},[...evidenceSecrets]):undefined;
      const lost=()=>abort.abort();client.on?.('error',lost);
      let result,automaticBlock=null;
      const pilot=channelListPilotAllowed(d,{source,targetSignature:signature(target)});
      try{
        const authorizedRead=async(method,...args)=>{
          try{
            await securityCheck();
            if(!await automaticPermit(client,id,claimToken))throw new DiagnosticError('interrupted','El monitoreo global fue pausado o cambió su revisión.',409);
            const current=await device(client,id);
            if(!same(current,d))throw new DiagnosticError('configuration','Cambió el destino registrado.',403);
            if(pilot&&!channelListPilotAllowed(current,{source,targetSignature:signature(target)}))throw new DiagnosticError('interrupted','El piloto de canales fue revocado o venció.',409);
            const approved=await authorizeRegisteredTarget(client,current,targets(),discoveryTargets());
            await permissionCheck(client,approved);
            const currentCredentials=await credentialStore.read(current,approved,client),currentCa=await targetCa(approved);
            if(evidenceSecrets){evidenceSecrets.add(currentCredentials.username);evidenceSecrets.add(currentCredentials.password);}
            try{
              const low=transportFactory(approved,currentCredentials,{ca:currentCa,signal,onRequest:trace.onRequest,...(evidenceSink&&method==='get'&&args[0]==='/ISAPI/System/workingstatus/chanStatus?format=json'?{captureChannelEvidence:true}:{})},client);
              if(typeof low[method]!=='function')throw new DiagnosticError('unsupported','Endpoint ISAPI no disponible.');
              return await trace.call(low,method,...args);
            }finally{currentCredentials.username='';currentCredentials.password='';}
          }catch(error){
            // Errores HTTP del DVR conservan su clasificación; los fallos de
            // precondiciones interrumpen toda la comprobación, sin falla física.
            if(['no_connection','timeout','authentication','unsupported','invalid_response','device_error','tls'].includes(error.category))throw error;
            automaticBlock=error.status===403?'target_not_authorized':error.category==='interrupted'?'interrupted':'security_unavailable';
            abort.abort();throw new DiagnosticError('interrupted','La verificación automática ya no está autorizada.',409);
          }
        };
        const manual=source==='manual'?transportFactory(target,credentials,{ca,signal,onRequest:trace.onRequest},client):null;
        const transport=source==='automatic'?{get:(...args)=>authorizedRead('get',...args),searchLogs:(...args)=>authorizedRead('searchLogs',...args)}:Object.fromEntries(['get','search','searchLogs'].filter(m=>typeof manual[m]==='function').map(m=>[m,(...args)=>trace.call(manual,m,...args)]));
        result=await runAdapter({transport,signal,source,secrets:[credentials.username,credentials.password],cache:d.capabilities?.isapi_cache,cacheBinding,...(evidenceSink?{channelEvidence:evidenceSink}:{}),...(pilot?{experimentalChanStatusList:true}:{})});
      }
      catch{result={version:1,source,status:'error',category:'device_error',device:{state:'error'},storage:{state:'unverified',disks:[]},channels:[],attempts:[]};}
      finally{client.removeListener?.('error',lost);evidenceSecrets?.clear();}
      // Una pausa remota durante la última petición tampoco confirma estados/incidencias.
      if(source==='automatic'&&!automaticBlock){
        try{await securityCheck();if(!await automaticPermit(client,id,claimToken))automaticBlock='interrupted';}
        catch{automaticBlock='security_unavailable';}
      }
      const finished=new Date(),duration=Math.max(0,Math.round(performance.now()-startedMono));
      const cacheUpdate=result._cache;delete result._cache;
      if(source==='automatic'&&(externalSignal?.aborted||automaticBlock))result={version:1,source,status:'unknown',category:'interrupted',block_reason:automaticBlock||'interrupted',device:{state:'unverified'},storage:{state:'unverified',disks:[]},channels:[],attempts:result.attempts||[]};
      result.source=source;
      result.target_signature=signature(target);
      Object.assign(result,trace.details(),{authentication_binding:authBinding.key,...(claimToken?{monitoring_claim_token:claimToken}:{})});
      await client.query('BEGIN');
      try{
        const current=await device(client,id,true);
        if(!same(current,d)||pilot&&!channelListPilotAllowed(current,{source,targetSignature:signature(target)})){result={version:1,source,status:'error',category:'configuration_changed',target_signature:signature(target),device:{state:'unverified'},storage:{state:'unverified',disks:[]},channels:[],attempts:result.attempts};}
        else {
          const state=result.device.state==='no_connection'?'offline':result.device.state==='normal'?(result.status==='ok'?'online':'degraded'):'unknown';
          const capabilities={observed_at:finished.toISOString(),channels_method:result.channels_method||null,storage_method:result.storage_method||null,endpoints:result.attempts.map(a=>({path:a.path,supported:a.category==='normal'?true:a.category==='unsupported'?false:null}))};
          await client.query("UPDATE devices SET status=$2,last_checked_at=$3,adapter_key='hikvision_isapi',capabilities=jsonb_set(capabilities,'{isapi}',$4::jsonb,true),capabilities_detected_at=$3 WHERE id=$1",[id,state,finished,capabilities]);
          if(cacheUpdate&&!['interrupted','configuration_changed'].includes(result.category))await client.query("UPDATE devices SET capabilities=jsonb_set(capabilities,'{isapi_cache}',$2::jsonb,true) WHERE id=$1",[id,cacheUpdate]);
          // Solo evidencia identificada de una consulta autorizada y reconocida.
          // Nunca crear huecos, reducir capacidad, borrar canales o alterar sus asociaciones.
          if(['chanStatus','video_inputs'].includes(result.channels_method)&&!result.channels_category){
            const numbers=[...new Set(result.channels.map(c=>c.number))];
            if(numbers.some(n=>!Number.isInteger(n)||n<1||n>65535)||numbers.length>1024)throw new DiagnosticError('invalid_response','Identidades de canal no válidas.');
            const minimum=Math.max(0,...numbers),before=current.channel_capacity;
            const after=before===null?(minimum||null):Math.max(before,minimum);
            if(after!==before)await client.query('UPDATE devices SET channel_capacity=$2 WHERE id=$1',[id,after]);
            let added=0;
            for(const number of numbers){
              const inserted=await client.query('INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number) VALUES($1,$2,$3,$4) ON CONFLICT(device_id,channel_number) DO NOTHING',[id,current.branch_id,current.device_type,number]);
              added+=inserted.rowCount;
            }
            result.channel_inventory={added,capacity_before:before,capacity_after:after};
          }
          const channelRows=(await client.query('SELECT id,channel_number FROM dvr_channels WHERE device_id=$1 ORDER BY channel_number FOR UPDATE',[id])).rows;
          for(const channel of channelRows){
            const observation=result.channels.find(item=>item.number===channel.channel_number);
            if(!observation)result.channels.push({number:channel.channel_number,state:'unverified',online:null,record:null,signal:null});
            const observed=observation?.state||'unverified',video=['normal','signal_present','no_video'].includes(observed)?observed:'unverified';
            await client.query('UPDATE dvr_channels SET video_state=$2,last_checked_at=$3 WHERE id=$1',[channel.id,video,finished]);
            const status=['normal','signal_present'].includes(observed)?'ok':observed==='no_video'?'critical':observed==='no_connection'?'error':'unknown';
            await client.query("INSERT INTO checks(device_id,channel_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,$2,'isapi_channel','hikvision_isapi',$3,$4,$5,$6,$7)",[id,channel.id,status,started,finished,duration,{version:1,parent_check_id:checkId,source,state:observed,number:channel.channel_number,record:observation?.record===0||observation?.record===1?observation.record:null}]);
          }
        }
        Object.assign(result,trace.details(),{authentication_binding:authBinding.key,...(claimToken?{monitoring_claim_token:claimToken}:{})});
        result.channels.sort((a,b)=>a.number-b.number);
        for(const attempt of result.attempts)await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,'isapi_endpoint','hikvision_isapi',$2,$3,$4,$5,$6)",[id,attempt.category==='normal'?'ok':attempt.category==='unsupported'?'unsupported':'error',attempt.started_at,attempt.finished_at,attempt.duration_ms,{version:1,parent_check_id:checkId,path:attempt.path,category:attempt.category,source}]);
        const saved=await client.query('UPDATE checks SET status=$2,finished_at=$3,latency_ms=$4,details=$5 WHERE id=$1 RETURNING id,device_id,status,started_at,finished_at,latency_ms,details',[checkId,result.status,finished,duration,result]);
        if(source==='automatic')await evaluateAutomaticIncidents(client,saved.rows[0]);
        await client.query('COMMIT');return {check:saved.rows[0]};
      }catch(error){await client.query('ROLLBACK').catch(()=>{client.destroyOnRelease=true;});throw error;}
    });},
    runRecordings(id,{period='15m',source='manual',claimToken,signal:externalSignal}={}){recordingPeriod(period);if(!['manual','automatic'].includes(source))throw new DiagnosticError('configuration','Origen no valido.',400);return locked(id,true,async client=>{
      const trace=requestTrace();
      let config=null,overrides=[],knownEvidence=[];if(source==='automatic'){await securityCheck();if(!await automaticPermit(client,id,claimToken)||externalSignal?.aborted)throw new DiagnosticError('interrupted','Monitoreo no autorizado.',409);config=(await client.query("SELECT r.* FROM device_recording_monitoring r JOIN device_monitoring m ON m.device_id=r.device_id WHERE r.device_id=$1 AND r.enabled AND m.claimed_kind='recordings' AND m.claim_token=$2",[id,claimToken])).rows[0];if(!config)throw new DiagnosticError('interrupted','Grabaciones automaticas deshabilitadas.',409);period=config.period;overrides=(await client.query('SELECT c.channel_number AS number,e.mode,e.gap_minutes FROM channel_recording_expectations e JOIN dvr_channels c ON c.id=e.channel_id WHERE e.device_id=$1 ORDER BY c.channel_number',[id])).rows;}
      if(source==='automatic')knownEvidence=(await client.query('SELECT c.channel_number AS number,e.* FROM channel_recording_evidence e JOIN dvr_channels c ON c.id=e.channel_id WHERE e.device_id=$1',[id])).rows;
      if(source==='manual'&&(await client.query("SELECT to_regclass('device_recording_monitoring') IS NOT NULL AS available")).rows[0]?.available)config=(await client.query('SELECT * FROM device_recording_monitoring WHERE device_id=$1',[id])).rows[0]||null;
      const recordingPolicy={time_basis:config?.time_basis||'protocol',time_basis_reference:config?.time_basis_reference||null,mode:config?.mode||'motion',gap_minutes:config?.gap_minutes||60,overrides};
      const signalCheck=source==='automatic'?(await client.query("SELECT finished_at,details FROM checks WHERE device_id=$1 AND check_type IN ('manual_isapi','automatic_isapi') AND finished_at IS NOT NULL ORDER BY id DESC LIMIT 1",[id])).rows[0]:null;
      const d=await device(client,id),target=await authorizeRegisteredTarget(client,d,targets(),discoveryTargets());
      await permissionCheck(client,target);const evidenceSignature=createHash('sha256').update(signature(target)+':'+recordingPolicy.time_basis).digest('hex');const credentials=await credentialStore.read(d,target,client),ca=await targetCa(target);
      const inventory=(await client.query('SELECT id,channel_number FROM dvr_channels WHERE device_id=$1 ORDER BY channel_number',[id])).rows;
      if(inventory.length>1024)throw new DiagnosticError('configuration','Inventario de canales demasiado grande.',400);
      const started=new Date(),mono=performance.now();
      const checkId=(await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,details) VALUES($1,$4,'hikvision_isapi','unknown',$2,$3) RETURNING id",[id,started,{version:1,kind:'recordings',source,period,in_progress:true,target_signature:signature(target)},source==='automatic'?'automatic_recordings':'manual_recordings'])).rows[0].id;
      const abort=new AbortController(),signal=AbortSignal.any([abort.signal,...(externalSignal?[externalSignal]:[]),AbortSignal.timeout(source==='automatic'?45000:period==='15m'?recordingDeadlineMs:Math.min(120000,recordingDeadlineMs*2))]),lost=()=>abort.abort();client.on?.('error',lost);
      let result;
      let clockWarning=null;if((await client.query("SELECT to_regclass('device_clock_monitoring') IS NOT NULL AS available")).rows[0]?.available){const clock=(await client.query('SELECT rule_state,details FROM device_clock_monitoring WHERE device_id=$1',[id])).rows[0];if(clock?.details?.target_signature===clockTargetSignature(d)){const z=clock.rule_state?.timezone;if(['warning','critical'].includes(clock?.rule_state?.confirmed_level))clockWarning={kind:'clock',level:clock.rule_state.confirmed_level,...clock.rule_state.confirmed_observation,verification_state:clock.details?.state||'unverifiable'};else if(z?.confirmed_level==='critical')clockWarning={kind:'timezone',level:z.confirmed_level,...z.confirmed_observation,verification_state:clock.details?.zone_state||'unverifiable'};}}
      let blocked=null;
      const permitted=async()=>{await securityCheck();if(signal.aborted||!await automaticPermit(client,id,claimToken))throw new DiagnosticError('interrupted','Verificacion pausada.',409);const row=(await client.query('SELECT revision FROM device_recording_monitoring WHERE device_id=$1 AND enabled',[id])).rows[0];if(!row||String(row.revision)!==String(config.revision))throw new DiagnosticError('interrupted','Cambio la configuracion.',409);const current=await device(client,id);if(!same(current,d))throw new DiagnosticError('interrupted','Cambio el destino.',409);return current;};
      const autoTransport=Object.fromEntries(['get','search','searchLogs'].map(method=>[method,async(...args)=>{try{const current=await permitted(),approved=await authorizeRegisteredTarget(client,current,targets(),discoveryTargets());await permissionCheck(client,approved);const secret=await credentialStore.read(current,approved,client),cert=await targetCa(approved);try{const low=transportFactory(approved,secret,{ca:cert,signal,onRequest:trace.onRequest},client);if(typeof low[method]!=='function')throw new DiagnosticError('unsupported','Endpoint ISAPI no disponible.');return await trace.call(low,method,...args);}finally{secret.username='';secret.password='';}}catch(e){if(!['no_connection','timeout','authentication','unsupported','invalid_response','device_error','tls'].includes(e.category)){blocked='interrupted';abort.abort();throw new DiagnosticError('interrupted','Verificacion interrumpida.',409);}throw e;}}]));
      try{result=await runRecordingAdapter({transport:source==='automatic'?autoTransport:transportFactory(target,credentials,{ca,signal,onRequest:trace.onRequest},client),channels:inventory.map(c=>c.channel_number),signal,period,timestampBasis:recordingPolicy.time_basis,...(source==='automatic'?{searchLimit:64,channelLimit:4,pageLimit:4,recentFirst:true}:{})});}
      catch{result={version:1,kind:'recordings',source:'manual',scope:'main_stream',period,status:'error',category:'device_error',window:null,channels:inventory.map(c=>({number:c.channel_number,state:'unverified'})),attempts:[]};}
      finally{client.removeListener?.('error',lost);}
      if(source==='automatic'){try{await permitted();}catch{blocked='interrupted';}}
      credentials.username='';credentials.password='';result.source=source;
      if(blocked||externalSignal?.aborted)result={...result,status:'unknown',category:'interrupted',block_reason:blocked||'interrupted',channels:inventory.map(c=>({number:c.channel_number,state:'unverified',category:'interrupted'}))};
      Object.assign(result,trace.details(),{...(claimToken?{monitoring_claim_token:claimToken}:{})});
      result.recording_policy=recordingPolicy;result.clock_warning=clockWarning;result.policy_signature=recordingPolicySignature(recordingPolicy);for(const c of result.channels){c.recording_health=recordingHealth(c,result.window,overrides.find(x=>x.number===c.number)||recordingPolicy);if(signalCheck?.details.target_signature===signature(target))c.signal_observation={state:signalCheck.details.channels?.find(x=>x.number===c.number)?.state||'unverified',observed_at:signalCheck.finished_at};}
      const finished=new Date(),duration=Math.max(0,Math.round(performance.now()-mono));result.target_signature=signature(target);
      for(const c of result.channels){const known=knownEvidence.find(x=>x.number===c.number&&x.target_signature===evidenceSignature);if(known)c.last_known_recording={started_at:known.last_recording_at,ended_at:known.last_recording_end_at,observed_at:known.observed_at,check_id:known.source_check_id};if(c.latest_verified&&c.last_recording_end_at&&!c.category&&Math.abs(result.window?.clock_difference_seconds||0)<=120)c.last_known_recording={started_at:c.last_recording_at,ended_at:c.last_recording_end_at,observed_at:finished.toISOString(),check_id:checkId};}
      await client.query('BEGIN');
      try{
        const current=await device(client,id,true);
        const currentChannels=(await client.query('SELECT id,channel_number FROM dvr_channels WHERE device_id=$1 ORDER BY channel_number FOR UPDATE',[id])).rows;
        if(!same(current,d)||JSON.stringify(currentChannels)!==JSON.stringify(inventory)){
          result={...result,status:'error',category:'configuration_changed',channels:inventory.map(c=>({number:c.channel_number,state:'unverified',category:'configuration_changed'}))};
        }else{
          for(const channel of inventory){
            const observation=result.channels.find(c=>c.number===channel.channel_number)||{number:channel.channel_number,state:'unverified'};
            const status=observation.state==='found'?'ok':observation.state==='not_found'?'ok':'unknown';
            if(source==='automatic'&&observation.last_known_recording?.check_id===checkId)await client.query('INSERT INTO channel_recording_evidence(channel_id,device_id,source_check_id,target_signature,last_recording_at,last_recording_end_at,observed_at) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(channel_id) DO UPDATE SET source_check_id=$3,target_signature=$4,last_recording_at=$5,last_recording_end_at=$6,observed_at=$7 WHERE channel_recording_evidence.target_signature<>$4 OR channel_recording_evidence.last_recording_end_at<=$6::timestamptz',[channel.id,id,checkId,evidenceSignature,observation.last_recording_at,observation.last_recording_end_at,finished]);
            await client.query("INSERT INTO checks(device_id,channel_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,$2,'isapi_recording','hikvision_isapi',$3,$4,$5,$6,$7)",[id,channel.id,status,started,finished,duration,{version:1,parent_check_id:checkId,source,kind:'recordings',scope:'main_stream',period,window:result.window,...observation}]);
          }
        }
        for(const attempt of result.attempts)await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,'isapi_endpoint','hikvision_isapi',$2,$3,$4,$5,$6)",[id,attempt.category==='normal'?'ok':attempt.category==='unsupported'?'unsupported':'error',attempt.started_at,attempt.finished_at,attempt.duration_ms,{version:1,parent_check_id:checkId,kind:'recordings',...attempt}]);
        Object.assign(result,trace.details(),{...(claimToken?{monitoring_claim_token:claimToken}:{})});
        const saved=await client.query('UPDATE checks SET status=$2,finished_at=$3,latency_ms=$4,details=$5 WHERE id=$1 RETURNING id,device_id,status,started_at,finished_at,latency_ms,details',[checkId,result.status,finished,duration,result]);
        if(source==='automatic')await evaluateAutomaticIncidents(client,saved.rows[0]);await client.query('COMMIT');return {check:saved.rows[0]};
      }catch(error){await client.query('ROLLBACK').catch(()=>{client.destroyOnRelease=true;});throw error;}
    });},
    recordingHistory(id,page={}){return history(id,{...page,recordings:true});},
    history(id,page={}){return history(id,page);}
  };
  async function history(id,{limit=20,offset=0,recordings=false}={}) {
      const d=await device(database,id);
      const count=await database.query("SELECT count(*)::int AS total FROM checks WHERE device_id=$1 AND check_type=ANY($2::text[])",[id,recordings?['manual_recordings','automatic_recordings']:['manual_isapi','automatic_isapi','automatic_tcp','automatic_icmp']]);
      const {rows}=await database.query("SELECT id,device_id,status,started_at,finished_at,latency_ms,details FROM checks WHERE device_id=$1 AND check_type=ANY($4::text[]) ORDER BY started_at DESC,id DESC LIMIT $2 OFFSET $3",[id,limit,offset,recordings?['manual_recordings','automatic_recordings']:['manual_isapi','automatic_isapi','automatic_tcp','automatic_icmp']]);
      const current=signature({deviceId:String(d.id),ip:d.ip_address,protocol:d.protocol,port:d.port});
      return {checks:rows.map(check=>({...check,observation_is_current:false,configuration_matches:check.details.target_signature===current,interrupted:!check.finished_at&&Date.now()-new Date(check.started_at)>(recordings?(check.details.period&&check.details.period!=='15m'?150000:90000):60000)})),total:count.rows[0].total,limit,offset};
    }
}
