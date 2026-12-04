import {createHash} from 'node:crypto';
import {targetIdentity} from '../diagnostics/targets.js';
import {InventoryError} from '../inventory/validation.js';
const states=['normal','issues','partial','unverified','disabled','no_connection'];
export function dashboardFilters(query={}) {
  if(Object.keys(query).some(k=>!['branch_number','state','incidents','limit','offset'].includes(k)))throw new InventoryError(400,'Filtros del panel no válidos.');
  const integer=(value,fallback,min,max)=>{if(value===undefined)return fallback;if(typeof value!=='string'||!/^\d+$/.test(value)||Number(value)<min||Number(value)>max)throw new InventoryError(400,'Paginación o sucursal no válida.');return Number(value);};
  const result={limit:integer(query.limit,20,1,50),offset:integer(query.offset,0,0,2147483647)};
  if(query.branch_number!==undefined)result.branch_number=integer(query.branch_number,null,1,65);
  if(query.state!==undefined){if(!states.includes(query.state))throw new InventoryError(400,'Estado no válido.');result.state=query.state;}
  if(query.incidents!==undefined){if(!['active','none'].includes(query.incidents))throw new InventoryError(400,'Filtro de incidencias no válido.');result.incidents=query.incidents;}
  return result;
}
const blocked=new Set(['authentication','tls','configuration','configuration_changed','interrupted']);
export function observedDevice(row,now,runtime) {
  const seconds=Math.max(120,Number(row.interval_seconds)*2+30);
  const finished=row.finished_at?new Date(row.finished_at):null;
  const age=finished?(now-finished)/1000:null;
  const expected=createHash('sha256').update(targetIdentity({deviceId:String(row.device_id),ip:row.ip_address,port:row.port,protocol:row.protocol})+(row.observed_method==='icmp_echo'?'|icmp_echo':'')).digest('hex');
  const matches=row.target_signature===expected&&(!row.observed_method||!row.check_method||row.observed_method===row.check_method);
  const fresh=!!finished&&Number.isFinite(age)&&age>=0&&age<=seconds&&matches;
  const allowed=fresh&&!blocked.has(row.category)&&!blocked.has(row.device_category);
  const tcp=row.check_kind==='connectivity';
  const reachable=allowed&&row.device_state==='normal'&&(row.authenticated===true||tcp);
  const connection=allowed&&row.device_state==='no_connection'&&['no_connection','timeout'].includes(row.device_category||row.category);
  const signal=reachable&&!row.channels_category?Number(row.no_video_count):0;
  const hdd=reachable&&!row.storage_category&&row.storage_state==='error'?Number(row.disk_error_count):0;
  const normal=tcp?reachable:reachable&&row.check_status==='ok'&&Number(row.channel_count)>0&&Number(row.channel_normal_count)===Number(row.channel_count)&&!row.channels_category&&
    row.storage_state==='normal'&&!row.storage_category&&Number(row.disk_count)>0&&Number(row.disk_normal_count)===Number(row.disk_count);
  const observed=connection?'no_connection':signal>0||hdd>0?'issues':normal?'normal':reachable?'partial':'unverified';
  const components={communication:{state:reachable?'authenticated':connection?'no_connection':'unverified'},
    hdd:{state:reachable&&!row.storage_category&&Number(row.disk_count)>0?(row.storage_state==='normal'&&Number(row.disk_normal_count)===Number(row.disk_count)?'normal':hdd>0?'error':'unverified'):'unverified'},
    signal:{confirmed:reachable&&!row.channels_category?Number(row.channel_normal_count)||0:0,no_video:signal,
      unverified:Math.max(0,(Number(row.channel_count)||0)-(reachable&&!row.channels_category?(Number(row.channel_normal_count)||0)+signal:0)),total:Number(row.channel_count)||0}};
  const configured=row.branch_enabled&&row.device_enabled&&row.schedule_configured&&(['tcp_connect','icmp_echo'].includes(row.check_method)||/hikvision/i.test(row.manufacturer||''));
  const effective=configured&&runtime.active===true;
  // Read-only projection of the existing automatic two-reading rule.
  // Manual checks, stale data and authentication errors cannot confirm offline.
  const recorder=['dvr','nvr'].includes(row.device_type||'dvr')&&!tcp;
  const ruleMatches=row.source==='automatic'&&String(row.connection_check_id||'')===String(row.check_id||'')&&!!row.check_id;
  const activeConnection=Number(row.connection_incidents)>0;
  let connectionState='unverified',connectionLabel='Sin verificar';
  if(recorder&&effective&&fresh){
    if(connection){
      if(ruleMatches&&Number(row.connection_failures)>=2&&activeConnection){connectionState='offline';connectionLabel='DVR fuera de línea';}
      else{connectionState='pending';connectionLabel='Sin comunicación — pendiente de confirmación';}
    }else if(blocked.has(row.category)||blocked.has(row.device_category)){
      connectionState='error';connectionLabel=(row.device_category||row.category)==='authentication'?'Error de autenticación':'Comprobación no verificable';
    }else if(reachable){connectionState=activeConnection?'recovering':'online';connectionLabel=activeConnection?'Comunicación restablecida — recuperación pendiente de confirmación':'DVR en línea';}
  }
  return {id:row.device_id,branch_number:row.number,name:row.device_name,model:row.model,monitoring_enabled:!!configured,monitoring_effective:!!effective,
    connection:recorder?{state:connectionState,label:connectionLabel,cause:'undetermined',message:connectionState==='offline'?'No se pudo establecer comunicación. Verifique la alimentación eléctrica y la conexión de red.':null,confirmed:connectionState==='offline',observed_at:finished?.toISOString()||null}:null,
    components,device_type:row.device_type||'dvr',check_method:row.check_method||'isapi',observation_scope:tcp?(row.observed_method||'tcp_connect'):'isapi',interval_seconds:Number(row.interval_seconds),state:!effective?'disabled':connection?'no_connection':Number(row.active_incidents)>0?'issues':observed,observed_state:observed,
    active_incidents:Number(row.active_incidents),last_checked_at:finished?.toISOString()||null,check_started_at:row.started_at?new Date(row.started_at).toISOString():null,
    check_id:row.check_id||null,source:['manual','automatic'].includes(row.source)?row.source:null,age_seconds:age===null?null:Math.floor(age),freshness_seconds:seconds,
    fresh,configuration_matches:matches,incomplete:!!row.check_id&&!finished,
    cameras_no_signal:signal,hdd_failures:hdd,channel_count:Number(row.channel_count),
    observation_reason:!row.check_id?'never_checked':!finished?'incomplete':!matches?'configuration_changed':!fresh?'stale':connection?'no_connection':observed==='issues'?'confirmed_problem':normal?(tcp?(row.observed_method==='icmp_echo'?'icmp_reply':'tcp_connected'):'normal'):'inconclusive'};
}
// Un recorrido indexado por DVR obtiene SOLO el último diagnóstico general.
// Las búsquedas de grabaciones y checks secundarios nunca reemplazan su observación.
const observationsSql=`SELECT b.number,b.name,b.enabled AS branch_enabled,d.id AS device_id,d.name AS device_name,d.model,d.manufacturer,d.device_type,m.check_method,
  host(d.ip_address) AS ip_address,d.port,d.protocol,d.enabled AS device_enabled,(m.device_id IS NOT NULL) AS schedule_configured,
  COALESCE(m.interval_seconds,900) AS interval_seconds,c.id AS check_id,c.started_at,c.finished_at,c.status AS check_status,
  c.details->>'check_method' AS observed_method,c.details->>'kind' AS check_kind,c.details->>'source' AS source,c.details->>'target_signature' AS target_signature,c.details->>'category' AS category,
  c.details->'device'->>'state' AS device_state,c.details->'device'->>'category' AS device_category,
  (c.details->'device'->'authenticated'='true'::jsonb) AS authenticated,c.details->>'channels_category' AS channels_category,
  c.details->'storage'->>'state' AS storage_state,c.details->'storage'->>'category' AS storage_category,
  ch.channel_count,ch.channel_normal_count,ch.no_video_count,hd.disk_count,hd.disk_normal_count,hd.disk_error_count,
  rs.failure_streak AS connection_failures,rs.success_streak AS connection_successes,rs.last_check_id AS connection_check_id
  FROM branches b LEFT JOIN devices d ON d.branch_id=b.id AND d.lifecycle_status='active'
  LEFT JOIN device_monitoring m ON m.device_id=d.id
  LEFT JOIN incident_rules_state rs ON rs.device_id=d.id AND rs.problem_type='connection' AND rs.channel_key=0
  LEFT JOIN LATERAL(SELECT id,started_at,finished_at,status,details FROM checks WHERE device_id=d.id
    AND check_type IN ('manual_isapi','automatic_isapi','automatic_tcp','automatic_icmp') ORDER BY started_at DESC,id DESC LIMIT 1)c ON true
  LEFT JOIN LATERAL(SELECT count(*)::int channel_count,count(*) FILTER(WHERE item->>'state' IN ('normal','signal_present'))::int channel_normal_count,
    count(*) FILTER(WHERE item->>'state'='no_video')::int no_video_count
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(c.details->'channels')='array' THEN c.details->'channels' ELSE '[]'::jsonb END)item)ch ON true
  LEFT JOIN LATERAL(SELECT count(*)::int disk_count,count(*) FILTER(WHERE item->>'state'='normal')::int disk_normal_count,
    count(*) FILTER(WHERE item->>'state'='error')::int disk_error_count
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(c.details->'storage'->'disks')='array' THEN c.details->'storage'->'disks' ELSE '[]'::jsonb END)item)hd ON true
  ORDER BY b.number,d.id`;
export function createDashboardService(database,{runtime=()=>({active:false}),now=()=>new Date()}={}) {
  async function snapshot() {
    const at=now(),run=await runtime();
    const client=await database.connect();let rows,incidents;
    try{
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      rows=(await client.query(observationsSql)).rows;
      incidents=(await client.query("SELECT b.number,d.id AS device_id,count(*)::int total,count(*) FILTER(WHERE i.problem_type='connection' AND i.origin='automatic')::int connection_total FROM incidents i JOIN devices d ON d.id=i.device_id JOIN branches b ON b.id=d.branch_id WHERE i.status<>'resolved' GROUP BY b.number,d.id")).rows;
      await client.query('COMMIT');
    }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
    const branchIncidents=new Map(),deviceIncidents=new Map(),connections=new Map();let activeIncidents=0;
    for(const row of incidents){branchIncidents.set(row.number,(branchIncidents.get(row.number)||0)+row.total);deviceIncidents.set(row.device_id,row.total);connections.set(row.device_id,row.connection_total);activeIncidents+=row.total;}
    const branches=new Map(),devices=[];
    for(const row of rows){
      if(!branches.has(row.number))branches.set(row.number,{number:row.number,name:row.name,enabled:row.branch_enabled,dvrs:[],active_incidents:branchIncidents.get(row.number)||0});
      if(row.device_id){const device=observedDevice({...row,active_incidents:deviceIncidents.get(row.device_id)||0,connection_incidents:connections.get(row.device_id)||0},at,run);devices.push(device);branches.get(row.number).dvrs.push(device);}
    }
    const list=[...branches.values()].map(branch=>{
      const dvrs=branch.dvrs,enabled=dvrs.filter(d=>d.monitoring_enabled).length,effective=dvrs.filter(d=>d.monitoring_effective).length;
      const observed=dvrs.length&&dvrs.every(d=>d.observed_state==='no_connection')?'no_connection':dvrs.some(d=>['issues','no_connection'].includes(d.observed_state))?'issues':dvrs.length&&dvrs.every(d=>d.observed_state==='normal')?'normal':dvrs.some(d=>['normal','partial'].includes(d.observed_state))?'partial':'unverified';
      const state=!effective?'disabled':observed==='no_connection'?'no_connection':branch.active_incidents>0||observed==='issues'?'issues':effective!==dvrs.length?'partial':observed;
      const dates=dvrs.map(d=>d.last_checked_at).filter(Boolean).sort();
      return {number:branch.number,name:branch.name,enabled:branch.enabled,device_count:dvrs.length,dvr_count:dvrs.filter(d=>d.device_type==='dvr'||d.device_type==='nvr').length,monitored_devices:enabled,effective_devices:effective,monitored_dvrs:dvrs.filter(d=>['dvr','nvr'].includes(d.device_type)&&d.monitoring_enabled).length,effective_dvrs:dvrs.filter(d=>['dvr','nvr'].includes(d.device_type)&&d.monitoring_effective).length,state,observed_state:observed,
        components:dvrs.map(d=>({id:d.id,name:d.name,...d.components})),active_incidents:branch.active_incidents,last_checked_at:dates.at(-1)||null,unverified_dvrs:dvrs.filter(d=>d.observed_state==='unverified').length};
    });
    return {generated_at:at.toISOString(),runtime:{active:run.active===true,error:!!run.error,status:run.status,enabled:run.enabled,reason:run.reason,persistent:run.persistent,last_sync_at:run.last_sync_at},branches:list,devices,
      summary:{registered_branches:list.length,active_devices:devices.length,monitored_devices:devices.filter(d=>d.monitoring_enabled).length,active_dvrs:devices.filter(d=>['dvr','nvr'].includes(d.device_type)).length,monitored_dvrs:devices.filter(d=>['dvr','nvr'].includes(d.device_type)&&d.monitoring_enabled).length,
        effective_dvrs:devices.filter(d=>d.monitoring_effective).length,active_incidents:activeIncidents,
        cameras_no_signal:devices.reduce((n,d)=>n+d.cameras_no_signal,0),hdd_failures:devices.reduce((n,d)=>n+d.hdd_failures,0)}};
  }
  return {
    async report(input={}) {
      const data=await snapshot();let rows=data.branches;
      if(input.branch_number!==undefined)rows=rows.filter(b=>b.number===input.branch_number);
      if(input.state)rows=rows.filter(b=>b.state===input.state);
      if(input.incidents)rows=rows.filter(b=>input.incidents==='active'?b.active_incidents>0:b.active_incidents===0);
      const limit=input.limit??20,offset=input.offset??0;
      return {generated_at:data.generated_at,runtime:data.runtime,summary:data.summary,branch_options:data.branches.map(b=>({number:b.number,name:b.name})),branches:rows.slice(offset,offset+limit),total:rows.length,limit,offset};
    },
    async devices(number,input={}) {
      const data=await snapshot(),branch=data.branches.find(b=>b.number===number);
      if(!branch)throw new InventoryError(404,'Sucursal no encontrada.');
      const rows=data.devices.filter(d=>d.branch_number===number),limit=input.limit??20,offset=input.offset??0;
      return {generated_at:data.generated_at,branch,devices:rows.slice(offset,offset+limit),total:rows.length,limit,offset};
    }
  };
}
