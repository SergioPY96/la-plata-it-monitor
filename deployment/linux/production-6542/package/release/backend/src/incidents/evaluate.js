const excluded = new Set(['authentication','tls','configuration','configuration_changed','interrupted']);
const key = row => row.problem_type + ':' + (row.channel_id || '0');
const titles = {connection:'DVR sin conexión',hdd:'HDD con falla confirmada',signal:'Cámara sin señal',recording:'Ausencia de grabacion bajo politica continua'};
const hddTitles={read_write_error:'Error de lectura/escritura del HDD',disk_error:'Falla del HDD',storage_error:'Error de almacenamiento del DVR'};

async function applyHddEvents(client,check,at){
  const recoveryIncidents=new Set();
  const events=check.details?.storage?.hdd_events?.events;
  if(!Array.isArray(events)||events.length>100)return;
  for(const item of [...events].sort((a,b)=>Date.parse(a.event_at)-Date.parse(b.event_at))){
    if(!item||!['read_write_error','disk_error','storage_error'].includes(item.code)||!['failure','recovery'].includes(item.state)||!/^([0-9a-f]{64})$/.test(item.fingerprint||'')||!Number.isFinite(Date.parse(item.event_at))||item.disk_id!==null&&item.disk_id!==undefined&&!/^[A-Za-z0-9_.-]{1,32}$/.test(item.disk_id))continue;
    if(item.state==='failure'){
      const inserted=await client.query(`INSERT INTO dvr_hdd_event_evidence(device_id,fingerprint,event_code,transition,event_at,observed_at,disk_id,channel_id,source_check_id,evidence_state)
        VALUES($1,$2,$3,'failure',$4,$5,$6,$7,$8,'active') ON CONFLICT(device_id,fingerprint) DO NOTHING RETURNING fingerprint`,
        [check.device_id,item.fingerprint,item.code,item.event_at,at,item.disk_id||null,item.channel_id||null,check.id]);
      if(!inserted.rowCount)continue;
      let incident=(await client.query("SELECT * FROM incidents WHERE device_id=$1 AND problem_type='hdd' AND origin='automatic' AND status<>'resolved' FOR UPDATE",[check.device_id])).rows[0];
      const title=hddTitles[item.code]||titles.hdd;
      const description=`Evento ISAPI confirmado: ${title}. Hora informada por el DVR: ${item.event_at}. Detectado por La Plata IT Monitor: ${new Date(at).toISOString()}. El estado puntual del disco no invalida este evento.`;
      if(!incident){
        incident=(await client.query(`INSERT INTO incidents(device_id,source_check_id,title,description,severity,status,origin,problem_type,first_detected_at,last_detected_at,opened_at,updated_at)
          VALUES($1,$2,$3,$4,'critical','open','automatic','hdd',$5,$5,$5,$5) RETURNING *`,[check.device_id,check.id,title,description,at])).rows[0];
        await client.query("INSERT INTO incident_events(incident_id,source_check_id,event_type,actor,previous_status,status,note,created_at) VALUES($1,$2,'opened','automatic',NULL,'open',$3,$4)",[incident.id,check.id,description.slice(0,500),at]);
      }else{
        await client.query('UPDATE incidents SET title=$2,description=$3,last_detected_at=$4,updated_at=$4 WHERE id=$1',[incident.id,title,description,at]);
        await client.query("INSERT INTO incident_events(incident_id,source_check_id,event_type,actor,previous_status,status,note,created_at) VALUES($1,$2,'failure_observed','automatic',$3,$3,$4,$5)",[incident.id,check.id,incident.status,description.slice(0,500),at]);
      }
      await client.query('UPDATE dvr_hdd_event_evidence SET incident_id=$3 WHERE device_id=$1 AND fingerprint=$2',[check.device_id,item.fingerprint,incident.id]);
      continue;
    }
    const inserted=await client.query(`INSERT INTO dvr_hdd_event_evidence(device_id,fingerprint,event_code,transition,event_at,observed_at,disk_id,channel_id,source_check_id,evidence_state,resolved_at)
      VALUES($1,$2,$3,'recovery',$4,$5,$6,$7,$8,'unmatched_recovery',NULL) ON CONFLICT(device_id,fingerprint) DO NOTHING RETURNING fingerprint`,
      [check.device_id,item.fingerprint,item.code,item.event_at,at,item.disk_id||null,item.channel_id||null,check.id]);
    if(!inserted.rowCount)continue;
    const candidates=(await client.query(`SELECT fingerprint,incident_id FROM dvr_hdd_event_evidence WHERE device_id=$1 AND event_code=$2 AND evidence_state='active' AND disk_id IS NOT DISTINCT FROM $3 AND event_at<=$4 ORDER BY event_at DESC LIMIT 3 FOR UPDATE`,[check.device_id,item.code,item.disk_id||null,item.event_at])).rows;
    if(!candidates.length||!item.disk_id&&candidates.length!==1)continue;
    for(const active of candidates){
      await client.query("UPDATE dvr_hdd_event_evidence SET evidence_state='recovered',resolved_at=$3 WHERE device_id=$1 AND fingerprint=$2",[check.device_id,active.fingerprint,at]);
      if(active.incident_id){recoveryIncidents.add(String(active.incident_id));await client.query("INSERT INTO incident_events(incident_id,source_check_id,event_type,actor,previous_status,status,note,created_at) SELECT id,$2,'recovery_pending','automatic',status,status,$3,$4 FROM incidents WHERE id=$1 AND status<>'resolved'",[active.incident_id,check.id,`Evento ISAPI de recuperación HDD recibido: ${item.event_at}. La resolución requiere además verificaciones HDD normales.`,at]);}
    }
    await client.query("UPDATE dvr_hdd_event_evidence SET evidence_state='recovered',resolved_at=$3,incident_id=$4 WHERE device_id=$1 AND fingerprint=$2",[check.device_id,item.fingerprint,at,candidates[0].incident_id]);
  }
  return recoveryIncidents;
}

// Solo consume el contrato normalizado del adaptador, nunca texto/XML crudo.
export function incidentObservations(details = {}, channels = []) {
  if(details.kind==='recordings')return channels.map(c=>{const value=details.channels?.find(x=>x.number===c.channel_number)?.recording_health;return {problem_type:'recording',channel_id:c.id,evidence:details.category==='interrupted'?'unknown':value?.state==='gap_confirmed'&&value.absence_is_failure===true?'failure':value?.state==='recording_confirmed'?'success':'unknown'};});
  if(details.kind==='connectivity'){const state=details.device?.state,category=details.category;return [{problem_type:'connection',channel_id:null,evidence:category==='interrupted'||!['normal','no_connection'].includes(state)?'unknown':state==='normal'?'success':'failure'}];}
  const device = details.device || {}, storage = details.storage || {};
  const blocked = excluded.has(details.category) || excluded.has(device.category);
  const reachable = !blocked && device.state === 'normal' && device.authenticated === true;
  const connection = blocked ? 'unknown' : device.state === 'no_connection' && ['no_connection','timeout'].includes(device.category || details.category) ? 'failure' : reachable ? 'success' : 'unknown';
  const disks = Array.isArray(storage.disks) ? storage.disks : [];
  const hdd = !reachable || storage.category && storage.category !== 'normal' ? 'unknown' :
    storage.state === 'error' && disks.some(d => d.state === 'error') ? 'failure' :
    storage.state === 'normal' && disks.length > 0 && disks.every(d => d.state === 'normal') ? 'success' : 'unknown';
  const observations = [{problem_type:'connection',channel_id:null,evidence:connection},{problem_type:'hdd',channel_id:null,evidence:hdd}];
  const reported = new Map((Array.isArray(details.channels) ? details.channels : []).map(c => [c.number,c]));
  for (const channel of channels) {
    const state = reported.get(channel.channel_number)?.state;
    observations.push({problem_type:'signal',channel_id:channel.id,evidence:!reachable || details.channels_category ? 'unknown' :
      state === 'no_video' ? 'failure' : ['normal','signal_present'].includes(state) ? 'success' : 'unknown'});
  }
  return observations;
}

// El llamador debe estar dentro de la transacción del diagnóstico. El bloqueo de
// dispositivo serializa también las transiciones administrativas y los reemplazos.
export async function evaluateAutomaticIncidents(client, check) {
  if (!check.finished_at || check.details?.source !== 'automatic') return;
  const recording=check.details.kind==='recordings',types=recording?['automatic_recordings']:['automatic_isapi','automatic_tcp','automatic_icmp'],cursorTable=recording?'incident_recording_cursor':'incident_device_cursor';
  const stored = (await client.query("SELECT * FROM checks WHERE id=$1 AND device_id=$2 AND check_type=ANY($3::text[]) AND finished_at IS NOT NULL",[check.id,check.device_id,types])).rows[0];
  if (!stored) return;
  const device = (await client.query('SELECT lifecycle_status FROM devices WHERE id=$1 FOR UPDATE',[stored.device_id])).rows[0];
  if (device?.lifecycle_status !== 'active') return;
  const cursor = (await client.query('SELECT * FROM '+cursorTable+' WHERE device_id=$1',[stored.device_id])).rows[0];
  if (cursor && BigInt(stored.id) <= BigInt(cursor.last_check_id)) return;
  if (!(await client.query('INSERT INTO incident_evaluations(check_id,device_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[stored.id,stored.device_id])).rowCount) return;
  const previous = (await client.query("SELECT id FROM checks WHERE device_id=$1 AND check_type=ANY($3::text[]) AND id<$2 ORDER BY id DESC LIMIT 1",[stored.device_id,stored.id,types])).rows[0];
  const schedule = (await client.query('SELECT last_outcome FROM '+(recording?'device_recording_monitoring':'device_monitoring')+' WHERE device_id=$1',[stored.device_id])).rows[0];
  const reset = cursor && (schedule?.last_outcome && schedule.last_outcome !== 'completed' || String(previous?.id || '') !== String(cursor.last_check_id) || cursor.target_signature !== (recording?stored.details.target_signature+':'+stored.details.policy_signature:stored.details.target_signature || null));
  const at = stored.finished_at;
  if (reset) await client.query("UPDATE incident_rules_state SET failure_streak=0,success_streak=0,first_failure_at=NULL WHERE device_id=$1 AND (problem_type='recording')=$2",[stored.device_id,recording]);
  const states = new Map((await client.query("SELECT * FROM incident_rules_state WHERE device_id=$1 AND (problem_type='recording')=$2",[stored.device_id,recording])).rows.map(row => [key(row),row]));
  const hddRecoveryIncidents=await applyHddEvents(client,stored,at);
  const pendingHdd=(await client.query("SELECT 1 FROM dvr_hdd_event_evidence WHERE device_id=$1 AND event_code IS NOT NULL AND evidence_state='active' LIMIT 1",[stored.device_id])).rowCount>0;
  const currentActive=new Map((await client.query("SELECT * FROM incidents WHERE device_id=$1 AND origin='automatic' AND status<>'resolved' FOR UPDATE",[stored.device_id])).rows.map(row => [key(row),row]));
  const channels = (await client.query('SELECT id,channel_number FROM dvr_channels WHERE device_id=$1 ORDER BY channel_number',[stored.device_id])).rows;
  for (const observation of incidentObservations(stored.details,channels)) {
    if(observation.problem_type==='hdd'&&pendingHdd)observation.evidence='unknown';
    const before = states.get(key(observation)), incident = currentActive.get(key(observation));
    if (observation.evidence === 'unknown' && !before && !incident) continue;
    const failed = observation.evidence === 'failure', good = observation.evidence === 'success';
    const failures = failed ? Math.min(2,(before?.failure_streak || 0) + 1) : 0;
    const successes = good ? Math.min(2,(before?.success_streak || 0) + 1) : 0;
    const first = failed ? before?.first_failure_at || at : null;
    await client.query(`INSERT INTO incident_rules_state(device_id,problem_type,channel_id,failure_streak,success_streak,first_failure_at,last_check_id)
      VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(device_id,problem_type,channel_key) DO UPDATE SET
      failure_streak=$4,success_streak=$5,first_failure_at=$6,last_check_id=$7`,
      [stored.device_id,observation.problem_type,observation.channel_id,failures,successes,first,stored.id]);
    let event, status, previousStatus = incident?.status || null, incidentId = incident?.id;
    if (!incident && failures === 2) {
      incidentId = (await client.query(`INSERT INTO incidents(device_id,channel_id,source_check_id,title,severity,status,origin,problem_type,first_detected_at,last_detected_at,opened_at,updated_at)
        VALUES($1,$2,$3,$4,'critical','open','automatic',$5,$6,$7,$7,$7) RETURNING id`,
        [stored.device_id,observation.channel_id,stored.id,stored.details.kind==='connectivity'?(stored.details.check_method==='icmp_echo'?'Sin respuesta ICMP':'Servicio TCP no disponible'):titles[observation.problem_type],observation.problem_type,first,at])).rows[0].id;
      event = 'opened'; status = 'open';
    } else if (incident && failed) {
      await client.query('UPDATE incidents SET last_detected_at=$2,updated_at=$2 WHERE id=$1',[incident.id,at]);
      event = 'failure_observed'; status = incident.status;
    } else if (incident && successes === 2) {
      await client.query("UPDATE incidents SET status='resolved',resolved_at=$2,updated_at=$2 WHERE id=$1",[incident.id,at]);
      event = 'recovered'; status = 'resolved';
    } else if (incident && good && !(observation.problem_type==='hdd'&&hddRecoveryIncidents.has(String(incident.id)))) { event = 'recovery_pending'; status = incident.status; }
    if (event) await client.query('INSERT INTO incident_events(incident_id,source_check_id,event_type,actor,previous_status,status,created_at) VALUES($1,$2,$3,\'automatic\',$4,$5,$6)',
      [incidentId,stored.id,event,previousStatus,status,at]);
  }
  await client.query('INSERT INTO '+cursorTable+'(device_id,last_check_id,target_signature) VALUES($1,$2,$3) ON CONFLICT(device_id) DO UPDATE SET last_check_id=$2,target_signature=$3',
    [stored.device_id,stored.id,recording?stored.details.target_signature+':'+stored.details.policy_signature:stored.details.target_signature || null]);
}
