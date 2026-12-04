import {observedDevice} from '../dashboard/service.js';
import {InventoryError} from './validation.js';

export function dvrInventoryFilters(query={}) {
  if(Object.keys(query).some(k=>!['branch_number','presence','issue','limit','offset'].includes(k)))throw new InventoryError(400,'Filtros de DVR no válidos.');
  const integer=(key,fallback,min,max)=>{const v=query[key];if(v===undefined)return fallback;if(typeof v!=='string'||!/^\d+$/.test(v)||Number(v)<min||Number(v)>max)throw new InventoryError(400,'Sucursal o paginación no válida.');return Number(v);};
  const out={limit:integer('limit',10,1,65),offset:integer('offset',0,0,2147483647),branch_number:integer('branch_number',undefined,1,65)};
  for(const [key,values]of [['presence',['registered','pending']],['issue',['authentication','connection','diagnostic']]])if(query[key]!==undefined){if(!values.includes(query[key]))throw new InventoryError(400,'Filtro de DVR no válido.');out[key]=query[key];}
  return out;
}

// One indexed latest-parent lookup per DVR. Never calls adapters or diagnostic services.
const sql=`SELECT n.number,b.id AS branch_id,COALESCE(b.name,'Sucursal '||lpad(n.number::text,2,'0')) AS branch_name,
 b.enabled AS branch_enabled,COALESCE(host(b.default_dvr_ip),'172.168.'||(100+n.number)::text||'.8') AS proposed_ip,
 d.id AS device_id,d.name AS device_name,d.model,d.manufacturer,d.device_type,d.lifecycle_status,
 host(d.ip_address) AS ip_address,d.port,d.protocol,d.enabled AS device_enabled,
 (m.device_id IS NOT NULL) AS schedule_configured,COALESCE(m.interval_seconds,900) AS interval_seconds,m.check_method,
 m.last_error_category AS job_error,m.last_attempt_at,
  c.id AS check_id,c.started_at,c.finished_at,c.status AS check_status,
  c.details->'channels' AS observed_channels,c.details->'storage' AS observed_storage,c.details->>'channels_category' AS channels_category,
 c.details->>'source' AS source,c.details->>'category' AS category,c.details->>'target_signature' AS target_signature,
 c.details->>'check_method' AS observed_method,c.details->>'kind' AS check_kind,
 c.details->'device'->>'state' AS device_state,c.details->'device'->>'category' AS device_category,
 (c.details->'device'->'authenticated'='true'::jsonb) AS authenticated,
 rs.failure_streak AS connection_failures,rs.success_streak AS connection_successes,rs.last_check_id AS connection_check_id,
 (SELECT count(*)::int FROM incidents i WHERE i.device_id=d.id AND i.origin='automatic'
  AND i.problem_type='connection' AND i.status<>'resolved') AS connection_incidents
 FROM generate_series(1,65)n(number) LEFT JOIN branches b ON b.number=n.number
 LEFT JOIN devices d ON d.branch_id=b.id AND d.device_type='dvr'
 LEFT JOIN device_monitoring m ON m.device_id=d.id
 LEFT JOIN incident_rules_state rs ON rs.device_id=d.id AND rs.problem_type='connection' AND rs.channel_key=0
 LEFT JOIN LATERAL(SELECT id,started_at,finished_at,status,details FROM checks
  WHERE device_id=d.id AND check_type IN ('manual_isapi','automatic_isapi','automatic_tcp','automatic_icmp')
  ORDER BY started_at DESC,id DESC LIMIT 1)c ON true
 ORDER BY n.number,d.id`;
const categories=new Set(['normal','authentication','no_connection','timeout','tls','unsupported','invalid_response','device_error','configuration','configuration_changed','interrupted','security_unavailable','credentials_unavailable','target_not_authorized','busy']);
export function inventoryDvr(row,at,runtime) {
  const active=row.lifecycle_status==='active';
  const channels=Array.isArray(row.observed_channels)?row.observed_channels:[],storage=row.observed_storage||{},disks=Array.isArray(storage.disks)?storage.disks:[];
  const observation=observedDevice({...row,device_enabled:active&&row.device_enabled,channel_count:channels.length,channel_normal_count:channels.filter(c=>['normal','signal_present'].includes(c.state)).length,no_video_count:channels.filter(c=>c.state==='no_video').length,storage_state:storage.state,storage_category:storage.category,disk_count:disks.length,disk_normal_count:disks.filter(d=>d.state==='normal').length,disk_error_count:disks.filter(d=>d.state==='error').length},at,runtime);
  const category=categories.has(row.device_category)?row.device_category:categories.has(row.category)?row.category:null;
  const job=categories.has(row.job_error)?row.job_error:null;
  const newerJob=job&&row.last_attempt_at&&(!row.started_at||new Date(row.last_attempt_at)>new Date(row.started_at));
  let issue='none',reason=category;
  if(newerJob){reason=job;issue=job==='authentication'?'authentication':['no_connection','timeout'].includes(job)?'connection':'diagnostic';}
  else if(!row.check_id)issue='unverified';
  else if(!row.finished_at){issue='diagnostic';reason='incomplete';}
  else if(!observation.configuration_matches){issue='diagnostic';reason='configuration_changed';}
  else if(category==='authentication')issue='authentication';
  else if(row.device_state==='no_connection'&&['no_connection','timeout'].includes(category))issue='connection';
  else if(['error','warning','critical','unknown','unsupported'].includes(row.check_status))issue='diagnostic';
  const communication=newerJob?{state:job==='authentication'?'error':['no_connection','timeout'].includes(job)?'pending':'unverified',confirmed:false,observed_at:null}:observation.connection;
  return {id:row.device_id,name:row.device_name,model:row.model,ip_address:row.ip_address,port:row.port,protocol:row.protocol,
    lifecycle_status:row.lifecycle_status,enabled:row.device_enabled===true,
    monitoring:{configured:row.schedule_configured===true,enabled:observation.monitoring_enabled,effective:observation.monitoring_effective,
      interval_seconds:row.schedule_configured?Number(row.interval_seconds):null,method:row.check_method||null},
    observation:{assessment:observation.observed_state,components:observation.components,check_id:row.check_id||null,source:observation.source,checked_at:observation.last_checked_at,
      age_seconds:observation.age_seconds,fresh:observation.fresh,configuration_matches:observation.configuration_matches,
      status:row.check_status||null,issue,reason,job_failed:!!newerJob,last_attempt_at:row.last_attempt_at||null,
      communication,observation_is_current:false}};
}
export function createDvrInventory(database,{runtime=()=>({active:false,status:'unknown'}),now=()=>new Date()}={}) {
  return {async report(filters={}) {
    const at=now(),run=await runtime(),client=await database.connect();let rows;
    try{await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');rows=(await client.query(sql)).rows;await client.query('COMMIT');}
    catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
    const groups=new Map();
    for(const row of rows){if(!groups.has(row.number))groups.set(row.number,{number:row.number,name:row.branch_name,registered:!!row.branch_id,
      enabled:row.branch_enabled===true,proposed_ip:row.proposed_ip,devices:[]});if(row.device_id)groups.get(row.number).devices.push(inventoryDvr(row,at,run));}
    const branches=[...groups.values()].map(b=>({...b,has_dvr:b.devices.some(d=>d.lifecycle_status==='active'),
      registered_dvrs:b.devices.length,current_dvrs:b.devices.filter(d=>d.lifecycle_status==='active').length}));
    const all=branches.flatMap(b=>b.devices),current=all.filter(d=>d.lifecycle_status==='active');
    const selected=branches.filter(b=>(filters.branch_number===undefined||b.number===filters.branch_number)&&
      (!filters.presence||(filters.presence==='registered')===b.has_dvr)&&
      (!filters.issue||b.devices.some(d=>d.lifecycle_status==='active'&&d.observation.issue===filters.issue)));
    const limit=filters.limit??10,offset=filters.offset??0;
    return {read_only:true,network_requests:0,generated_at:at.toISOString(),
      runtime:{active:run.active===true,status:['active','paused','disabled','blocked','starting'].includes(run.status)?run.status:'unknown'},
      summary:{registered_dvrs:all.length,current_dvrs:current.length,replaced_dvrs:all.length-current.length,
        enabled_dvrs:current.filter(d=>d.monitoring.enabled).length,effective_dvrs:current.filter(d=>d.monitoring.effective).length,
        branches_with_dvr:branches.filter(b=>b.has_dvr).length,pending_branches:branches.filter(b=>!b.has_dvr).length,total_branches:branches.length},
      branches:selected.slice(offset,offset+limit),total:selected.length,limit,offset};
  }};
}
