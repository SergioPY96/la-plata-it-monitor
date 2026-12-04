import { tagRecordingError,wireShape } from './recording-technical.js';
import { parsePayload } from './parse.js';
import http from 'node:http';
import https from 'node:https';
import { DiagnosticError } from '../../../diagnostics/errors.js';
import { digestAuthorization,authenticationChallenges,selectDigestChallenge } from './digest.js';
export const PATHS=Object.freeze({info:'/ISAPI/System/deviceInfo',channels:'/ISAPI/System/workingstatus/chanStatus?format=json',legacyChannels:'/ISAPI/System/Video/inputs/channels',storage:'/ISAPI/ContentMgmt/Storage',storageHdd:'/ISAPI/ContentMgmt/Storage/hdd',time:'/ISAPI/System/time',search:'/ISAPI/ContentMgmt/search',logSearch:'/ISAPI/ContentMgmt/logSearch',hdd:'/ISAPI/System/workingstatus/hdStatus?format=json'});
const permitted=new Set(Object.entries(PATHS).filter(([key])=>!['search','logSearch'].includes(key)).map(([,path])=>path));
export function createIsapiTransport(target,credentials,{ca,timeoutMs=4000,maxBytes=262144,signal}={}) {
  async function once(path,method,body,authorization) {
    if(!(method==='GET'&&permitted.has(path)||method==='POST'&&[PATHS.search,PATHS.logSearch].includes(path)&&typeof body==='string'&&Buffer.byteLength(body)<=8192)||!['http','https'].includes(target.protocol))throw new DiagnosticError('configuration','Consulta no autorizada.',403);
    if(signal?.aborted)throw new DiagnosticError('timeout','Plazo total agotado.');
    return new Promise((resolve,reject)=>{
      let size=0,settled=false;
      const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);error?reject(error):resolve(value);};
      const request=(target.protocol==='https'?https:http).request({hostname:target.ip,port:target.port,path,method,agent:false,rejectUnauthorized:true,ca,
        headers:{Accept:'application/json, application/xml, text/xml','Accept-Encoding':'identity',Connection:'close',...(method==='POST'?{'Content-Type':'application/xml; charset=utf-8','Content-Length':Buffer.byteLength(body)}:{}),...(authorization?{Authorization:authorization}:{})},maxHeaderSize:16384},response=>{
        const chunks=[];
        response.on('data',chunk=>{size+=chunk.length;if(size>maxBytes){request.destroy();finish(tagRecordingError(new DiagnosticError('invalid_response','Respuesta demasiado grande.'),{reason:'response_size_limit',response_bytes:Math.min(size,1000000),http_status:response.statusCode}));}else chunks.push(chunk);});
        response.on('end',()=>finish(null,{status:response.statusCode,challenge:response.rawHeaders.flatMap((v,i,a)=>i%2===0&&v.toLowerCase()==='www-authenticate'?[a[i+1]]:[]),body:Buffer.concat(chunks).toString('utf8')}));
        response.on('aborted',()=>finish(new DiagnosticError('no_connection','Respuesta interrumpida.')));
        response.on('error',()=>finish(new DiagnosticError('no_connection','Respuesta interrumpida.')));
      });
      const abort=()=>{request.destroy();finish(new DiagnosticError('timeout','Tiempo de espera agotado.'));};
      const timer=setTimeout(abort,timeoutMs);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
      request.on('error',error=>finish(new DiagnosticError(['CERT_HAS_EXPIRED','DEPTH_ZERO_SELF_SIGNED_CERT','ERR_TLS_CERT_ALTNAME_INVALID','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN','CERT_NOT_YET_VALID'].includes(error.code)?'tls':'no_connection','No se pudo establecer una conexión segura con el equipo.')));
      request.end(body);
    });
  }
  async function send(path,method,body){
    let result=await once(path,method,body);let authenticated=false;
    if(result.status===401){
      let authorization;
      const digest=selectDigestChallenge(result.challenge);
      if(digest)authorization=digestAuthorization(digest,credentials,path,{method});
      else if(authenticationChallenges(result.challenge).some(v=>/^Basic(?:\s|$)/i.test(v))&&target.protocol==='https')authorization='Basic '+Buffer.from(credentials.username+':'+credentials.password).toString('base64');
      else throw Object.assign(new DiagnosticError('authentication','Autenticación no compatible; Basic solo se permite con HTTPS.',401),{authentication_reason:'challenge_invalid'});
      result=await once(path,method,body,authorization);authenticated=result.status>=200&&result.status<300;
    }
    const httpFailure=error=>tagRecordingError(error,{...wireShape({body:result.body,http_status:result.status}),reason:error.category==='authentication'?'authentication_rejected':error.category==='unsupported'?'endpoint_unsupported':error.category==='device_error'?'device_response_error':result.status===400?'request_format_rejected':'http_response_rejected'});
    if([401,403].includes(result.status))throw httpFailure(Object.assign(new DiagnosticError('authentication','El DVR rechazó la autenticación.',401),{authentication_reason:result.status===403?'access_denied':'credentials_rejected'}));
    if([404,405,501].includes(result.status))throw httpFailure(new DiagnosticError('unsupported','Endpoint no compatible.'));
    if(result.status>=300&&result.status<400)throw httpFailure(new DiagnosticError('invalid_response','Redirección rechazada.'));
    if(result.status===400&&method==='POST'){
      // Clasificar primero ResponseStatus: una autenticación o falla explícita
      // no se debe ocultar con una alternativa de formato.
      try{parsePayload(result.body,{search:true});}
      catch(error){if(error instanceof DiagnosticError&&error.category!=='invalid_response')throw httpFailure(error);}
      throw httpFailure(new DiagnosticError('invalid_response','Formato de búsqueda no admitido.'));
    }
    if(result.status<200||result.status>=300)throw httpFailure(new DiagnosticError('device_error','El DVR devolvió un error.'));
    return {body:result.body,authenticated,http_status:result.status};
  }
  return {get:path=>send(path,'GET'),search:body=>send(PATHS.search,'POST',body),searchLogs:body=>send(PATHS.logSearch,'POST',body)};
}
