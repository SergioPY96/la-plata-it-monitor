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
const signature=target=>createHash('sha256').update(targetIdentity(target)).digest('hex');
const same=(a,b)=>['ip_address','port','protocol','device_type','manufacturer','branch_id'].every(key=>String(a[key])===String(b[key]));
export function createDiagnosticService(database,{targets=configuredTargets,discoveryTargets=configuredDiscoveryTargets,credentialStore=createCredentialStore(database),transportFactory=createIsapiTransport,runAdapter=runHikvisionDiagnostic,deadlineMs=20000,runRecordingAdapter=runRecordingVerification,recordingDeadlineMs=60000,securityCheck=monitoringSecurityCheck,permissionCheck=async()=>{}}={}) {
  async function device(client,id,lock=false) {
    const {rows}=await client.query('SELECT id,branch_id,device_type,manufacturer,host(ip_address) AS ip_address,port,protocol,channel_capacity,lifecycle_status,adapter_key FROM devices WHERE id=$1'+(lock?' FOR UPDATE':''),[id]);
    if(!rows[0])throw new DiagnosticError('configuration','Dispositivo no encontrado.',404);return rows[0];
  }
  async function locked(id,capacity,work) {
    const client=await database.connect();let deviceLocked=false,slot=null,broken;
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
      client.release(broken);
    }
  }
  const overview=createDvrOverview(database,{authorize:async(client,d)=>{const t=await authorizeRegisteredTarget(client,d,targets(),discoveryTargets());await permissionCheck(client,t);return t;},validateCredentials:async(client,d,target)=>{const value=await credentialStore.read(d,target,client);value.username='';value.password='';await targetCa(target);return true;}});
  return {
    overview,
    configureCredentials(id,body){
      const input=credentialInput(body);
      return locked(id,false,async client=>{
        await client.query('BEGIN');
        try{const d=await device(client,id,true),target=await authorizeRegisteredTarget(client,d,targets(),discoveryTargets());await permissionCheck(client,target);const result=await credentialStore.save(d,target,input,client);await client.query('COMMIT');return result;}
        catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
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
      const started=new Date(),startedMono=performance.now();
      const inserted=await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,details) VALUES($1,$4,'hikvision_isapi','unknown',$2,$3) RETURNING id",[id,started,{version:1,source,in_progress:true,target_signature:signature(target)},source==='automatic'?'automatic_isapi':'manual_isapi']);
      const checkId=inserted.rows[0].id,abort=new AbortController(),signal=AbortSignal.any([abort.signal,AbortSignal.timeout(Math.min(deadlineMs,20000)),...(externalSignal?[externalSignal]:[])]);
      const lost=()=>abort.abort();client.on?.('error',lost);
      let result,automaticBlock=null;
      try{
        const transport=source==='automatic'?{async get(path){
          try{
            await securityCheck();
            if(!await automaticPermit(client,id,claimToken))throw new DiagnosticError('interrupted','El monitoreo global fue pausado o cambió su revisión.',409);
            const current=await device(client,id);
            if(!same(current,d))throw new DiagnosticError('configuration','Cambió el destino registrado.',403);
            const approved=await authorizeRegisteredTarget(client,current,targets(),discoveryTargets());
            const currentCredentials=await credentialStore.read(current,approved,client),currentCa=await targetCa(approved);
            return await transportFactory(approved,currentCredentials,{ca:currentCa,signal},client).get(path);
          }catch(error){
            // Errores HTTP del DVR conservan su clasificación; los fallos de
            // precondiciones interrumpen toda la comprobación, sin falla física.
            if(['no_connection','timeout','authentication','unsupported','invalid_response','device_error','tls'].includes(error.category))throw error;
            automaticBlock=error.status===403?'target_not_authorized':error.category==='interrupted'?'interrupted':'security_unavailable';
            abort.abort();throw new DiagnosticError('interrupted','La verificación automática ya no está autorizada.',409);
          }
        }}:transportFactory(target,credentials,{ca,signal},client);
        result=await runAdapter({transport,signal,secrets:[credentials.username,credentials.password]});
      }
      catch{result={version:1,source,status:'error',category:'device_error',device:{state:'error'},storage:{state:'unverified',disks:[]},channels:[],attempts:[]};}
      finally{client.removeListener?.('error',lost);}
      // Una pausa remota durante la última petición tampoco confirma estados/incidencias.
      if(source==='automatic'&&!automaticBlock){
        try{await securityCheck();if(!await automaticPermit(client,id,claimToken))automaticBlock='interrupted';}
        catch{automaticBlock='security_unavailable';}
      }
      const finished=new Date(),duration=Math.max(0,Math.round(performance.now()-startedMono));
      if(source==='automatic'&&(externalSignal?.aborted||automaticBlock))result={version:1,source,status:'unknown',category:'interrupted',block_reason:automaticBlock||'interrupted',device:{state:'unverified'},storage:{state:'unverified',disks:[]},channels:[],attempts:result.attempts||[]};
      result.source=source;
      result.target_signature=signature(target);
      await client.query('BEGIN');
      try{
        const current=await device(client,id,true);
        if(!same(current,d)){result={version:1,source,status:'error',category:'configuration_changed',target_signature:signature(target),device:{state:'unverified'},storage:{state:'unverified',disks:[]},channels:[],attempts:result.attempts};}
        else {
          const state=result.device.state==='no_connection'?'offline':result.device.state==='normal'?(result.status==='ok'?'online':'degraded'):'unknown';
          const capabilities={observed_at:finished.toISOString(),channels_method:result.channels_method||null,storage_method:result.storage_method||null,endpoints:result.attempts.map(a=>({path:a.path,supported:a.category==='normal'?true:a.category==='unsupported'?false:null}))};
          await client.query("UPDATE devices SET status=$2,last_checked_at=$3,adapter_key='hikvision_isapi',capabilities=jsonb_set(capabilities,'{isapi}',$4::jsonb,true),capabilities_detected_at=$3 WHERE id=$1",[id,state,finished,capabilities]);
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
        result.channels.sort((a,b)=>a.number-b.number);
        for(const attempt of result.attempts)await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,'isapi_endpoint','hikvision_isapi',$2,$3,$4,$5,$6)",[id,attempt.category==='normal'?'ok':attempt.category==='unsupported'?'unsupported':'error',attempt.started_at,attempt.finished_at,attempt.duration_ms,{version:1,parent_check_id:checkId,path:attempt.path,category:attempt.category,source}]);
        const saved=await client.query('UPDATE checks SET status=$2,finished_at=$3,latency_ms=$4,details=$5 WHERE id=$1 RETURNING id,device_id,status,started_at,finished_at,latency_ms,details',[checkId,result.status,finished,duration,result]);
        if(source==='automatic')await evaluateAutomaticIncidents(client,saved.rows[0]);
        await client.query('COMMIT');return {check:saved.rows[0]};
      }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
    });},
    runRecordings(id,{period='15m'}={}){recordingPeriod(period);return locked(id,true,async client=>{
      const d=await device(client,id),target=await authorizeRegisteredTarget(client,d,targets(),discoveryTargets());
      await permissionCheck(client,target);const credentials=await credentialStore.read(d,target,client),ca=await targetCa(target);
      const inventory=(await client.query('SELECT id,channel_number FROM dvr_channels WHERE device_id=$1 ORDER BY channel_number',[id])).rows;
      if(inventory.length>1024)throw new DiagnosticError('configuration','Inventario de canales demasiado grande.',400);
      const started=new Date(),mono=performance.now();
      const checkId=(await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,details) VALUES($1,'manual_recordings','hikvision_isapi','unknown',$2,$3) RETURNING id",[id,started,{version:1,kind:'recordings',source:'manual',period,in_progress:true,target_signature:signature(target)}])).rows[0].id;
      const abort=new AbortController(),signal=AbortSignal.any([abort.signal,AbortSignal.timeout(period==='15m'?recordingDeadlineMs:Math.min(120000,recordingDeadlineMs*2))]),lost=()=>abort.abort();client.on?.('error',lost);
      let result;
      try{result=await runRecordingAdapter({transport:transportFactory(target,credentials,{ca,signal},client),channels:inventory.map(c=>c.channel_number),signal,period});}
      catch{result={version:1,kind:'recordings',source:'manual',scope:'main_stream',period,status:'error',category:'device_error',window:null,channels:inventory.map(c=>({number:c.channel_number,state:'unverified'})),attempts:[]};}
      finally{client.removeListener?.('error',lost);}
      const finished=new Date(),duration=Math.max(0,Math.round(performance.now()-mono));result.target_signature=signature(target);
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
            await client.query("INSERT INTO checks(device_id,channel_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,$2,'isapi_recording','hikvision_isapi',$3,$4,$5,$6,$7)",[id,channel.id,status,started,finished,duration,{version:1,parent_check_id:checkId,source:'manual',kind:'recordings',scope:'main_stream',period,window:result.window,...observation}]);
          }
        }
        for(const attempt of result.attempts)await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,'isapi_endpoint','hikvision_isapi',$2,$3,$4,$5,$6)",[id,attempt.category==='normal'?'ok':attempt.category==='unsupported'?'unsupported':'error',attempt.started_at,attempt.finished_at,attempt.duration_ms,{version:1,parent_check_id:checkId,kind:'recordings',...attempt}]);
        const saved=await client.query('UPDATE checks SET status=$2,finished_at=$3,latency_ms=$4,details=$5 WHERE id=$1 RETURNING id,device_id,status,started_at,finished_at,latency_ms,details',[checkId,result.status,finished,duration,result]);
        await client.query('COMMIT');return {check:saved.rows[0]};
      }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
    });},
    recordingHistory(id,page={}){return history(id,{...page,recordings:true});},
    history(id,page={}){return history(id,page);}
  };
  async function history(id,{limit=20,offset=0,recordings=false}={}) {
      const d=await device(database,id);
      const count=await database.query("SELECT count(*)::int AS total FROM checks WHERE device_id=$1 AND check_type=ANY($2::text[])",[id,recordings?['manual_recordings']:['manual_isapi','automatic_isapi','automatic_tcp','automatic_icmp']]);
      const {rows}=await database.query("SELECT id,device_id,status,started_at,finished_at,latency_ms,details FROM checks WHERE device_id=$1 AND check_type=ANY($4::text[]) ORDER BY started_at DESC,id DESC LIMIT $2 OFFSET $3",[id,limit,offset,recordings?['manual_recordings']:['manual_isapi','automatic_isapi','automatic_tcp','automatic_icmp']]);
      const current=signature({deviceId:String(d.id),ip:d.ip_address,protocol:d.protocol,port:d.port});
      return {checks:rows.map(check=>({...check,observation_is_current:false,configuration_matches:check.details.target_signature===current,interrupted:!check.finished_at&&Date.now()-new Date(check.started_at)>(recordings?(check.details.period&&check.details.period!=='15m'?150000:90000):60000)})),total:count.rows[0].total,limit,offset};
    }
}
