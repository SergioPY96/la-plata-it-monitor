import {getRuntimePolicy} from './runtime-policy.js';
export function readerPath(path){return typeof path==='string'&&path.length<=4096&&!/[\\#\r\n]/.test(path)&&!path.startsWith('//')&&/^\/(?:health|branches|dashboard(?:\/branches\/(?:[1-9]|[1-5][0-9]|6[0-5])\/devices)?|inventory\/(?:access|dvr-overview)|devices(?:\/[1-9]\d{0,18}(?:\/(?:channels|diagnostic-overview|checks|recording-checks))?)?|incidents(?:\/overview|\/[1-9]\d{0,18}(?:\/events)?)?|notifications)(?:\?[^#\r\n]*)?$/.test(path);}
export function createNativeReader({policy=getRuntimePolicy(),invoke=globalThis.__TAURI_INTERNALS__?.invoke}={}){
 const available=policy.development===true&&typeof invoke==='function';
 return {available,async get(server,path){if(!available||!readerPath(path))throw 'READ_ONLY_FORBIDDEN';return invoke('reader_get',{server,path});},async status(){if(!available)return {available:false};return invoke('reader_status');}};
}
export function readerError(code){
 const missing=['AUTHORIZATION_NOT_FOUND','READER_NOT_CONFIGURED'].includes(code);
 return {status:missing||code==='AUTHORIZATION_REJECTED'?401:code==='READ_ONLY_FORBIDDEN'||code==='SERVER_BINDING_MISMATCH'||code==='CLIENT_NOT_ALLOWED'?403:code==='AUTHORIZATION_SERVER_UNAVAILABLE'?503:0,category:missing?'reader_not_configured':code==='AUTHORIZATION_REJECTED'?'reader_revoked_or_expired':code==='TLS_VALIDATION_FAILED'?'reader_tls':'reader_unavailable',message:missing?'Falta una autorización de lectura exclusiva de Desarrollo. No se utilizará la autorización administrativa de producción.':code==='AUTHORIZATION_REJECTED'?'La autorización de lectura venció o fue revocada en el servidor.':code==='SERVER_BINDING_MISMATCH'?'La autorización de lectura pertenece a otro servidor.':code==='TLS_VALIDATION_FAILED'?'No se pudo validar el certificado HTTPS del lector.':code==='READ_ONLY_FORBIDDEN'?'Consulta no permitida para el lector.':'La autorización de lectura no está disponible. Verifique la conexión y la configuración segura.'};
}
