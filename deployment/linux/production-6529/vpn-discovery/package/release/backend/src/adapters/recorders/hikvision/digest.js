import { createHash,randomBytes } from 'node:crypto';
import { DiagnosticError } from '../../../diagnostics/errors.js';
const fail=()=>new DiagnosticError('authentication','Método de autenticación no compatible o rechazado.',401);
export function digestAuthorization(challenge,{username,password},uri,{cnonce=randomBytes(16).toString('hex'),nc='00000001',method='GET'}={}) {
  if(!['GET','POST'].includes(method))throw fail();
  if(typeof challenge!=='string'||challenge.length>8192||!/^Digest\s/i.test(challenge))throw fail();
  const parameters={};const source=challenge.replace(/^Digest\s+/i,'');
  for(const match of source.matchAll(/([a-zA-Z][a-zA-Z0-9_-]*)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^,\s]+))/g)){
    const key=match[1].toLowerCase();if(key in parameters)throw fail();parameters[key]=(match[2]??match[3]).replace(/\\(.)/g,'$1');
  }
  const {realm,nonce,opaque}=parameters,algorithm=(parameters.algorithm||'MD5').toUpperCase();
  if(!realm||!nonce||![realm,nonce,opaque||'',username].every(value=>!/[\r\n\x00]/.test(value))||!['MD5','MD5-SESS','SHA-256','SHA-256-SESS'].includes(algorithm)||parameters.userhash==='true')throw fail();
  const qop=parameters.qop;if(qop&&!qop.split(',').map(v=>v.trim().toLowerCase()).includes('auth'))throw fail();
  const hash=value=>createHash(algorithm.startsWith('MD5')?'md5':'sha256').update(value,'utf8').digest('hex');
  let ha1=hash(username+':'+realm+':'+password);if(algorithm.endsWith('-SESS'))ha1=hash(ha1+':'+nonce+':'+cnonce);
  const ha2=hash(method+':'+uri),response=hash(ha1+':'+nonce+':'+(qop?nc+':'+cnonce+':auth:':'')+ha2);
  const quote=value=>'"'+value.replace(/["\\]/g,'\\$&')+'"';
  const parts=[['username',username],['realm',realm],['nonce',nonce],['uri',uri],['response',response]].map(([key,value])=>key+'='+quote(value));
  parts.push('algorithm='+algorithm);if(opaque)parts.push('opaque='+quote(opaque));
  if(qop)parts.push('qop=auth','nc='+nc,'cnonce='+quote(cnonce));else if(algorithm.endsWith('-SESS'))parts.push('cnonce='+quote(cnonce));
  return 'Digest '+parts.join(', ');
}
