import {createHash} from 'node:crypto';
import {DiagnosticError} from '../diagnostics/errors.js';
const conflict=()=>new DiagnosticError('configuration_changed','La configuración del equipo cambió. Actualice sus datos antes de continuar.',412);
export function requireConfigurationVersion(value,{required=false}={}){
 if(value===undefined){if(required)throw new DiagnosticError('configuration','Se requiere If-Match para modificar esta configuración.',428);return undefined;}
 if(typeof value!=='string'||!/^"monitor-config-v1-[a-f0-9]{64}"$/.test(value))throw conflict();
 return value;
}
export function matchConfigurationVersion(actual,expected){if(actual!==expected)throw conflict();}
export function conditionalOperation(value){if(value===undefined)return undefined;if(typeof value!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value))throw new DiagnosticError('configuration','Identificador de operación no válido.',400);return value;}
export const conditionalRequestHash=(id,expected,body)=>createHash('sha256').update(JSON.stringify([String(id),expected,body.enabled,body.interval_seconds,body.check_method??null])).digest('hex');
export async function readConfiguration(client,id,{lock=false}={}){
 // Conditional writes already hold the device row. Runtime leases/checks do
 // not change the version. Branch/admin writes are fenced until commit.
 if(lock){
  await client.query('SELECT device_id FROM device_monitoring WHERE device_id=$1 FOR UPDATE',[id]);
  await client.query('SELECT b.id FROM branches b JOIN devices d ON d.branch_id=b.id WHERE d.id=$1 FOR SHARE OF b',[id]);
 }
 const row=(await client.query(`SELECT d.id::text device_id,d.branch_id::text branch_id,
 b.number branch_number,d.enabled device_enabled,b.enabled branch_enabled,
 d.lifecycle_status,d.device_type,d.manufacturer,d.ip_address::text target_ip,d.port,d.protocol,
 (m.device_id IS NOT NULL) configured,coalesce(m.interval_seconds,900) interval_seconds,
 coalesce(m.check_method,'isapi') check_method,
 coalesce((SELECT max(a.id)::text FROM monitoring_audit a WHERE
 (a.action='device_config' AND (a.device_id=d.id OR a.device_id IS NULL)) OR
 (a.action='branch_config' AND a.branch_id=d.branch_id)),'0') administrative_revision
 FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id
 WHERE d.id=$1`,[id])).rows[0];
 if(!row)throw new DiagnosticError('configuration','Dispositivo no encontrado.',404);
 const identity=createHash('sha256').update(JSON.stringify([row.device_id,row.branch_id,row.device_type,row.manufacturer,row.target_ip,row.port,row.protocol,row.lifecycle_status])).digest('hex');
 const value={protocol:'atomic-if-match-v1',device_id:row.device_id,branch_number:row.branch_number,device_enabled:row.device_enabled,branch_enabled:row.branch_enabled,lifecycle_status:row.lifecycle_status,configured:row.configured,interval_seconds:row.interval_seconds,check_method:row.check_method,administrative_revision:row.administrative_revision,target_identity:identity};
 const version='"monitor-config-v1-'+createHash('sha256').update(JSON.stringify(value)).digest('hex')+'"';
 return {...value,version};
}
