import { createHash,randomBytes } from 'node:crypto';
import { DiagnosticError } from '../../../diagnostics/errors.js';
const fail=()=>Object.assign(new DiagnosticError('authentication','No se pudo negociar HTTP Digest; las credenciales no fueron enviadas.',401),{authentication_reason:'challenge_invalid'});
// Separate challenges without splitting quoted commas (realm, qop, opaque).
export function authenticationChallenges(value){
  const values=Array.isArray(value)?value:[value];
  if(values.some(v=>typeof v!=='string')||values.join('').length>8192)throw fail();
  const result=[];
  for(const source of values){
    let start=0,quoted=false,escaped=false;
    for(let i=0;i<source.length;i++){
      const c=source[i];
      if(escaped){escaped=false;continue;}
      if(quoted&&c==='\\'){escaped=true;continue;}
      if(c==='"'){quoted=!quoted;continue;}
      if(c===','&&!quoted&&/^\s*[!#$%&'*+.^_`|~0-9a-z-]+(?:\s+|$)(?!\s*=)/i.test(source.slice(i+1))){result.push(source.slice(start,i).trim());start=i+1;}
    }
    if(quoted||escaped)throw fail();
    result.push(source.slice(start).trim());
  }
  return result.filter(Boolean);
}
export function selectDigestChallenge(value){
  const challenges=authenticationChallenges(value),digests=challenges.filter(v=>/^Digest\s/i.test(v));
  if(!digests.length)return null;
  for(const challenge of digests){try{digestAuthorization(challenge,{username:'validation',password:''},'/');return challenge;}catch{}}
  throw fail();
}
export function digestAuthorization(challenge,{username,password},uri,{cnonce=randomBytes(16).toString('hex'),nc='00000001',method='GET'}={}) {
  if(!['GET','POST'].includes(method))throw fail();
  if(typeof challenge!=='string'||challenge.length>8192||!/^Digest\s/i.test(challenge))throw fail();
  const selected=authenticationChallenges(challenge).filter(v=>/^Digest\s/i.test(v));
  if(selected.length!==1)throw fail();
  const parameters=Object.create(null);const source=selected[0].replace(/^Digest\s+/i,'');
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
  parts.push('algorithm='+algorithm);if(opaque!==undefined)parts.push('opaque='+quote(opaque));
  if(qop)parts.push('qop=auth','nc='+nc,'cnonce='+quote(cnonce));else if(algorithm.endsWith('-SESS'))parts.push('cnonce='+quote(cnonce));
  return 'Digest '+parts.join(', ');
}
