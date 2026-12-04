import {InventoryError} from '../inventory/validation.js';
const invalid=()=>new InventoryError(400,'Filtros o confirmación de lectura no válidos.');
export function notificationFilters(query={}){
 if(Object.keys(query).some(k=>!['branch_number','type','read','from','to','limit','offset'].includes(k)))throw invalid();
 const integer=(value,fallback,min,max)=>{if(value===undefined)return fallback;if(typeof value!=='string'||!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<min||Number(value)>max)throw invalid();return Number(value);};
 const result={limit:integer(query.limit,20,1,100),offset:integer(query.offset,0,0,2147483647)};
 if(query.branch_number!==undefined)result.branch_number=integer(query.branch_number,null,1,65);
 if(query.type!==undefined){if(!['connection','hdd','signal','recording','clock','timezone'].includes(query.type))throw invalid();result.type=query.type;}
 if(query.read!==undefined){if(!['read','unread'].includes(query.read))throw invalid();result.read=query.read;}
 for(const name of ['from','to'])if(query[name]!==undefined){
  const value=query[name];
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)||!Number.isFinite(Date.parse(value)))throw invalid();
  if(new Date(value).toISOString().slice(0,10)!==value.slice(0,10))throw invalid();result[name]=new Date(value).toISOString();
 }
 if(result.from&&result.to&&result.from>=result.to)throw invalid();
 return result;
}
export function notificationReadInput(body,all=false){
 if(!body||Array.isArray(body)||Object.keys(body).length!==1||body.confirm!==(all?'READ_ALL_NOTIFICATIONS':'READ_NOTIFICATION'))throw invalid();
}
export function createNotificationService(database){
 async function transaction(work,readonly=false){const client=await database.connect();try{await client.query(readonly?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN');const result=await work(client);await client.query('COMMIT');return result;}catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}}
 return {
  async list(input={}){return transaction(async client=>{
   const clauses=[],values=[];
   for(const [key,column,op]of [['branch_number','branch_number','='],['type','problem_type','='],['from','created_at','>='],['to','created_at','<']])if(input[key]!==undefined){values.push(input[key]);clauses.push(column+op+'$'+values.length);}
   if(input.read)clauses.push('read_at IS '+(input.read==='read'?'NOT NULL':'NULL'));
   const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
   const total=(await client.query('SELECT count(*)::int n FROM notifications'+where,values)).rows[0].n;
   const unread=(await client.query('SELECT count(*)::int n FROM notifications WHERE read_at IS NULL')).rows[0].n;
   const limit=input.limit??20,offset=input.offset??0;
   const rows=(await client.query('SELECT id,event_id,incident_id,branch_number,branch_name,device_id,device_name,channel_number,problem_type,status,event_type,created_at,read_at FROM notifications'+where+' ORDER BY created_at DESC,id DESC LIMIT $'+(values.length+1)+' OFFSET $'+(values.length+2),[...values,limit,offset])).rows;
   return {notifications:rows,total,unread_count:unread,limit,offset,shared_inbox:true};
  },true);},
  async read(id=null){return transaction(async client=>{
   if(id!==null&&!(await client.query('SELECT id FROM notifications WHERE id=$1',[id])).rowCount)throw new InventoryError(404,'Notificación no encontrada.');
   const result=await client.query(`WITH changed AS (UPDATE notifications SET read_at=now() WHERE read_at IS NULL ${id===null?'':'AND id=$1'} RETURNING id)
    INSERT INTO notification_read_audit(notification_id,action,actor) SELECT id,'${id===null?'read_all':'read_one'}','administrator' FROM changed RETURNING notification_id`,id===null?[]:[id]);
   return {marked_count:result.rowCount};
  });}
 };
}