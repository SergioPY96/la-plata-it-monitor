const fs=require('fs');const f='backend/src/diagnostics/service.js';let s=fs.readFileSync(f,'utf8');s="import {observeClock} from './clock.js';\nimport {saveClockObservation} from './clock-store.js';\nimport {serverClockReference} from '../monitoring/server-clock.js';\n"+s;s=s.replace('recordingDeadlineMs=60000,securityCheck','recordingDeadlineMs=60000,clockReference=serverClockReference,securityCheck');
const point='    configureCredentials(id,body){';s=s.replace(point,`    runClock(id,{claimToken,signal:externalSignal}={}){return locked(id,true,async client=>{
      await securityCheck();if(!await automaticPermit(client,id,claimToken)||externalSignal?.aborted)throw new DiagnosticError('interrupted','Monitoreo de hora no autorizado.',409);
      const job=(await client.query("SELECT claimed_kind FROM device_monitoring WHERE device_id=$1 AND claim_token=$2",[id,claimToken])).rows[0];if(job?.claimed_kind!=='clock')throw new DiagnosticError('interrupted','Reclamo de hora no válido.',409);
      const d=await device(client,id);let credentials,target,result;const started=new Date(),signal=AbortSignal.any([AbortSignal.timeout(10000),...(externalSignal?[externalSignal]:[])]);
      const ref=await clockReference();
      try{
        if(d.device_type!=='dvr'||!/hikvision/i.test(d.manufacturer||''))result={state:'unverifiable',reason:'unsupported'};
        else if(!ref.synchronized)result={state:'unverifiable',reason:'server_not_synchronized'};
        else{
          target=await authorizeRegisteredTarget(client,d,targets(),discoveryTargets());await permissionCheck(client,target);
          const rejected=(await client.query("SELECT id FROM checks WHERE device_id=$1 AND details->>'category'='authentication' AND finished_at>now()-interval '15 minutes' ORDER BY id DESC LIMIT 1",[id])).rows[0];
          if(rejected)result={state:'unverifiable',reason:'authentication_cooldown',category:'authentication'};
          else{
            credentials=await credentialStore.read(d,target,client);const ca=await targetCa(target);
            result=await observeClock({reference:async()=>ref,getTime:async path=>{
              await securityCheck();if(!await automaticPermit(client,id,claimToken)||signal.aborted)throw new DiagnosticError('interrupted','Verificación interrumpida.',409);
              const current=await device(client,id);if(!same(current,d))throw new DiagnosticError('interrupted','Destino modificado.',409);
              await permissionCheck(client,await authorizeRegisteredTarget(client,current,targets(),discoveryTargets()));
              return transportFactory(target,credentials,{ca,signal},client).get(path);
            }});
          }
        }
      }catch(error){result={state:'unverifiable',reason:['authentication','tls','timeout','no_connection','unsupported'].includes(error.category)?error.category:'configuration',category:error.category==='authentication'?'authentication':'unverifiable'};}
      finally{if(credentials){credentials.username='';credentials.password='';}}
      const finished=new Date();result={version:1,kind:'clock',source:'automatic',interval_seconds:900,server_reference:ref,...result};
      if(!await automaticPermit(client,id,claimToken)||externalSignal?.aborted||!same(await device(client,id),d))result={version:1,kind:'clock',source:'automatic',interval_seconds:900,state:'unverifiable',reason:'interrupted',category:'interrupted',server_reference:ref};
      result.category=result.category||(result.state==='verified'?'normal':'unverifiable');result.status=result.state==='verified'?(result.observed_level==='normal'?'ok':'warning'):'unknown';
      const targetSignature=target?signature(target):createHash('sha256').update(JSON.stringify([d.id,d.ip_address,d.port,d.protocol])).digest('hex');result.target_signature=targetSignature;
      await client.query('BEGIN');try{
        await client.query('SELECT id FROM devices WHERE id=$1 FOR UPDATE',[id]);
        const check=(await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,'automatic_clock','hikvision_isapi',$2,$3,$4,$5,$6) RETURNING *",[id,result.status,started,finished,Math.max(0,finished-started),result])).rows[0];
        await saveClockObservation(client,check,targetSignature);await client.query('COMMIT');return {check};
      }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
    });},
`+point);
// Add current confirmed clock evidence to recording checks without extra DVR traffic.
s=s.replace('      let result;\n      let blocked=null;',`      let result;\n      let clockWarning=null;if((await client.query("SELECT to_regclass('device_clock_monitoring') IS NOT NULL AS available")).rows[0]?.available){const clock=(await client.query('SELECT rule_state,details FROM device_clock_monitoring WHERE device_id=$1',[id])).rows[0];if(['warning','critical'].includes(clock?.rule_state?.confirmed_level))clockWarning={level:clock.rule_state.confirmed_level,...clock.rule_state.confirmed_observation,verification_state:clock.details?.state||'unverifiable'};}\n      let blocked=null;`);
s=s.replace('      const finished=new Date(),duration=', '      const finished=new Date(),duration=');
const anchor="      result.recording_policy=recordingPolicy;";if(s.includes(anchor))s=s.replace(anchor,anchor+'result.clock_warning=clockWarning;');else{const match=s.match(/.{0,45}recording_policy.{0,65}/g);console.log('RECORDING_ANCHOR',match);}
fs.writeFileSync(f,s);console.log('Clock diagnostic integration written');