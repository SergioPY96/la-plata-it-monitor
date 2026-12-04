import { isIP } from 'node:net';
export class InventoryError extends Error {
  constructor(status, message) { super(message); this.status=status; }
}
export const TYPES=['dvr','nvr','camera','computer','ip_phone','router','printer','gateway','other'];
export const PROTOCOLS=['http','https','rtsp','onvif','tcp','udp','snmp','sip'];
export const recorder = type => ['dvr','nvr'].includes(type);
export function id(value) {
  if(typeof value==='number'&&!Number.isSafeInteger(value))throw new InventoryError(400,'Identificador no válido.');
  const text=String(value);
  if (!/^[1-9]\d{0,18}$/.test(text) || BigInt(text)>9223372036854775807n) throw new InventoryError(400,'Identificador no válido.');
  return text;
}
function integer(value,min,max,label) {
  if (!Number.isInteger(value)||value<min||value>max) throw new InventoryError(400,`${label} no válido.`);
  return value;
}
function text(value,label,max=160) {
  if(typeof value!=='string'||!value.trim()||value.trim().length>max) throw new InventoryError(400,`${label} no válido.`);
  return value.trim();
}
function shape(body,keys) {
  if(!body||typeof body!=='object'||Array.isArray(body)||!Object.keys(body).length||Object.keys(body).some(key=>!keys.includes(key))) {
    throw new InventoryError(400,'Campos no permitidos o formulario vacío.');
  }
}
export function deviceInput(body,partial=false) {
  const keys=['branch_number','name','device_type','manufacturer','model','ip_address','port','protocol','channel_capacity','firmware_version','serial_number'];
  shape(body,keys);
  if(!partial&&['branch_number','name','device_type','ip_address'].some(key=>!(key in body))) throw new InventoryError(400,'Complete sucursal, nombre, tipo e IP.');
  const output={};
  for(const [key,value] of Object.entries(body)) {
    if(key==='branch_number')output[key]=integer(value,1,65,'Número de sucursal');
    else if(key==='device_type') {if(!TYPES.includes(value))throw new InventoryError(400,'Tipo de dispositivo no válido.');output[key]=value;}
    else if(key==='ip_address') {const address=typeof value==='string'?value.trim():'';if(!isIP(address)||/[/%]/.test(address))throw new InventoryError(400,'Dirección IP no válida.');output[key]=address;}
    else if(key==='port'||key==='channel_capacity')output[key]=value===null?null:integer(value,1,65535,key==='port'?'Puerto':'Cantidad de canales');
    else if(key==='protocol') {if(value!==null&&!PROTOCOLS.includes(value))throw new InventoryError(400,'Protocolo no válido.');output[key]=value;}
    else output[key]=value===null&&key!=='name'?null:text(value,key==='name'?'Nombre':'Texto de inventario');
  }
  if(output.device_type&&!recorder(output.device_type)&&output.channel_capacity!=null)throw new InventoryError(400,'Solo DVR/NVR admiten cantidad de canales.');
  return output;
}
export function channelInput(body,partial=false) {
  shape(body,['channel_number','name','camera_device_id']);
  if(!partial&&!('channel_number'in body))throw new InventoryError(400,'Indique el número de canal.');
  const output={};
  if('channel_number'in body)output.channel_number=integer(body.channel_number,1,65535,'Número de canal');
  if('name'in body)output.name=body.name===null?null:text(body.name,'Nombre del canal');
  if('camera_device_id'in body)output.camera_device_id=body.camera_device_id===null?null:id(body.camera_device_id);
  return output;
}
export function listInput(query) {
  if(Object.keys(query).some(key=>!['branch_number','device_type','limit','offset'].includes(key)))throw new InventoryError(400,'Filtro no válido.');
  const number=(value,min,max,label)=>{if(typeof value!=='string'||!/^\d+$/.test(value))throw new InventoryError(400,`${label} no válido.`);return integer(Number(value),min,max,label);};
  const result={limit:query.limit===undefined?100:number(query.limit,1,1000,'Límite'),offset:query.offset===undefined?0:number(query.offset,0,2147483647,'Desplazamiento')};
  if(query.branch_number!==undefined)result.branch_number=number(query.branch_number,1,65,'Sucursal');
  if(query.device_type!==undefined){if(!TYPES.includes(query.device_type))throw new InventoryError(400,'Tipo no válido.');result.device_type=query.device_type;}
  return result;
}
