import {createAlertOverview} from './overview.js';
import { InventoryError,id } from '../inventory/validation.js';
const types=['connection','hdd','signal','recording','clock','timezone','manual'],statuses=['open','acknowledged','resolved'];
const invalid=()=>new InventoryError(400,'Filtros o estado de incidencia no válidos.');
export function incidentFilters(query={}) {
  if(Object.keys(query).some(k=>!['branch_number','device_id','type','status','origin','limit','offset'].includes(k)))throw invalid();
  const number=(value,fallback,min,max)=>{if(value===undefined)return fallback;if(typeof value!=='string'||!/^\d+$/.test(value)||Number(value)<min||Number(value)>max)throw invalid();return Number(value);};
  const result={limit:number(query.limit,50,1,100),offset:number(query.offset,0,0,2147483647)};
  if(query.device_id!==undefined)result.device_id=id(query.device_id);
  if(query.branch_number!==undefined)result.branch_number=number(query.branch_number,null,1,65);
  for(const [key,allowed]of [['type',types],['status',['active',...statuses]],['origin',['manual','automatic']]])if(query[key]!==undefined){if(!allowed.includes(query[key]))throw invalid();result[key]=query[key];}
  return result;
}
export function incidentStateInput(body) {
  if(!body||Array.isArray(body)||Object.keys(body).some(k=>!['confirm','status','note'].includes(k))||body.confirm!=='UPDATE_INCIDENT_STATE'||!statuses.includes(body.status)||body.note!==undefined&&(typeof body.note!=='string'||body.note.length>500))throw invalid();
  return {status:body.status,note:body.note?.trim()||null};
}
const select=`SELECT i.id,i.device_id,i.channel_id,i.title,i.description,i.severity,i.status,i.origin,i.problem_type,
  i.source_check_id,i.opened_at,i.resolved_at,i.first_detected_at,i.last_detected_at,i.updated_at,
  b.number AS branch_number,b.name AS branch_name,d.name AS device_name,d.model,d.lifecycle_status,d.device_type,host(d.ip_address) AS ip_address,c.channel_number,c.name AS channel_name,
  CASE WHEN i.problem_type='connection' AND d.device_type IN ('dvr','nvr') THEN 100 WHEN i.problem_type='hdd' THEN 90 WHEN i.problem_type='recording' THEN 80 WHEN i.problem_type='signal' THEN 70 WHEN i.problem_type IN ('clock','timezone') AND i.severity='critical' THEN 85 WHEN i.problem_type='clock' THEN 45 WHEN i.severity='critical' THEN 60 WHEN i.severity='warning' THEN 40 ELSE 10 END AS priority,
  GREATEST(0,EXTRACT(EPOCH FROM(COALESCE(i.resolved_at,now())-COALESCE(i.first_detected_at,i.opened_at))))::bigint AS duration_seconds,
  CASE WHEN i.status=\'resolved\' THEN CASE WHEN EXISTS(SELECT 1 FROM incident_events e WHERE e.incident_id=i.id AND e.event_type='recovered') THEN 'recovered' ELSE 'administratively_resolved' END
   WHEN i.status='acknowledged' THEN 'acknowledged'
   WHEN EXISTS(SELECT 1 FROM incident_events e WHERE e.incident_id=i.id AND e.event_type='failure_observed') THEN 'persistent' ELSE 'new' END AS tracking_state
  FROM incidents i JOIN devices d ON d.id=i.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN dvr_channels c ON c.id=i.channel_id`;
export function createIncidentService(database) {
  async function get(id,client=database){const row=(await client.query(select+' WHERE i.id=$1',[id])).rows[0];if(!row)throw new InventoryError(404,'Incidencia no encontrada.');return row;}
  return {
    overview:createAlertOverview(database),
    async list(input={}) {
      const clauses=[],values=[];if(input.status==='active')clauses.push("i.status<>'resolved'");
      for(const [key,column]of [['branch_number','b.number'],['device_id','i.device_id'],['status','i.status'],['origin','i.origin']])if(input[key]!==undefined&&!(key==='status'&&input[key]==='active')){values.push(input[key]);clauses.push(column+'=$'+values.length);}
      if(input.type!==undefined){values.push(input.type);clauses.push("COALESCE(i.problem_type,'manual')=$"+values.length);}
      const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
      const total=(await database.query('SELECT count(*)::int n FROM incidents i JOIN devices d ON d.id=i.device_id JOIN branches b ON b.id=d.branch_id'+where,values)).rows[0].n;
      const limit=input.limit??50,offset=input.offset??0;
      const rows=(await database.query(select+where+' ORDER BY (i.status=\'resolved\'),priority DESC,b.number,COALESCE(i.first_detected_at,i.opened_at),i.id DESC LIMIT $'+(values.length+1)+' OFFSET $'+(values.length+2),[...values,limit,offset])).rows;
      return {incidents:rows,total,limit,offset};
    },
    async get(id){return {incident:await get(id)};},
    async history(id,{limit=50,offset=0}={}){
      const incident=await get(id),total=(await database.query('SELECT count(*)::int n FROM incident_events WHERE incident_id=$1',[id])).rows[0].n;
      const rows=(await database.query('SELECT id,source_check_id,event_type,actor,previous_status,status,note,created_at FROM incident_events WHERE incident_id=$1 ORDER BY created_at DESC,id DESC LIMIT $2 OFFSET $3',[id,limit,offset])).rows;
      return {incident,events:rows,total,limit,offset};
    },
    async setState(id,input) {
      const client=await database.connect();
      try{
        await client.query('BEGIN');const initial=await get(id,client);
        await client.query('SELECT id FROM devices WHERE id=$1 FOR UPDATE',[initial.device_id]);
        const current=(await client.query('SELECT * FROM incidents WHERE id=$1 FOR UPDATE',[id])).rows[0];
        if(current.status==='resolved'&&input.status!=='resolved')throw new InventoryError(409,'La incidencia resuelta conserva su historial y no puede reabrirse.');
        if(current.status!==input.status){
          await client.query("UPDATE incidents SET status=$2,resolved_at=CASE WHEN $2='resolved' THEN now() ELSE NULL END,updated_at=now() WHERE id=$1",[id,input.status]);
          await client.query("INSERT INTO incident_events(incident_id,event_type,actor,previous_status,status,note) VALUES($1,'status_changed','administrator',$2,$3,$4)",[id,current.status,input.status,input.note]);
          if(current.origin==='automatic'&&input.status==='resolved'&&current.problem_type==='clock')await client.query("UPDATE device_clock_monitoring SET rule_state=rule_state||'{\"warning_streak\":0,\"critical_streak\":0,\"normal_streak\":0,\"warning_only_streak\":0,\"confirmed_level\":\"normal\",\"confirmed_observation\":null}'::jsonb WHERE device_id=$1",[current.device_id]);
          if(current.origin==='automatic'&&input.status==='resolved'&&current.problem_type==='timezone')await client.query("UPDATE device_clock_monitoring SET rule_state=jsonb_set(rule_state,'{timezone}','{}'::jsonb) WHERE device_id=$1",[current.device_id]);
          if(current.origin==='automatic'&&input.status==='resolved')await client.query('UPDATE incident_rules_state SET failure_streak=0,success_streak=0,first_failure_at=NULL WHERE device_id=$1 AND problem_type=$2 AND channel_key=COALESCE($3::bigint,0)',[current.device_id,current.problem_type,current.channel_id]);
        }
        const incident=await get(id,client);await client.query('COMMIT');return {incident};
      }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
    }
  };
}