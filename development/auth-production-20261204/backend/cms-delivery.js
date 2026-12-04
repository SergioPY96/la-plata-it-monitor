import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawn} from 'node:child_process';import {X509Certificate} from 'node:crypto';import {hash} from './crypto.js';
// Receives only the approved public recipient certificate, never its private key.
export function createCmsDelivery({certificate,expectedRecipientSha256,openssl='/usr/bin/openssl'}){
 if(!Buffer.isBuffer(certificate)||certificate.length>16384||!/^[a-f0-9]{64}$/.test(expectedRecipientSha256||''))throw Error('RECIPIENT_REQUIRED');
 const cert=new X509Certificate(certificate);if(hash(cert.raw)!==expectedRecipientSha256||Date.parse(cert.validFrom)>Date.now()||Date.parse(cert.validTo)<=Date.now())throw Error('RECIPIENT_REJECTED');
 // OpenSSL reopens its certificate path; Node socket-backed pipes cannot be reopened
 // through /dev/fd. Supply a regular descriptor containing ONLY the public certificate.
 // Codes remain on stdin, never a plaintext file, argument, environment or shell.
 if(process.platform!=='linux'||openssl!=='/usr/bin/openssl')throw Error('LINUX_CMS_ADAPTER_REQUIRED');
 const meta=fs.lstatSync(openssl);if(!meta.isFile()||meta.uid!==0||(meta.mode&0o022)!==0)throw Error('OPENSSL_PERMISSIONS');
 return {recipientSha256:expectedRecipientSha256,seal(value){return new Promise((resolve,reject)=>{
  if(Date.parse(cert.validTo)<=Date.now())return reject(Error('RECIPIENT_EXPIRED'));
  const raw=Buffer.from(JSON.stringify(value));if(raw.length>16384){raw.fill(0);return reject(Error('RECOVERY_PACKET_LIMIT'));}
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-recovery-public-'));fs.chmodSync(folder,0o700);
  const file=path.join(folder,'recipient.pem');let fd,child;
  try{fs.writeFileSync(file,certificate,{flag:'wx',mode:0o600});fd=fs.openSync(file,'r');
   fs.unlinkSync(file);fs.rmdirSync(folder);
   child=spawn(openssl,['cms','-encrypt','-binary','-aes256','-outform','DER','/dev/fd/3'],{stdio:['pipe','pipe','ignore',fd]});
  }catch{raw.fill(0);return reject(Error('CMS_PUBLIC_RECIPIENT_UNAVAILABLE'));}finally{if(fd!==undefined)fs.closeSync(fd);}
  let bytes=0,parts=[],finished=false;
  const finish=(error)=>{if(finished)return;finished=true;clearTimeout(timer);raw.fill(0);if(error)reject(error);else resolve(Buffer.concat(parts));};
  const timer=setTimeout(()=>{child.kill('SIGKILL');finish(Error('CMS_TIMEOUT'));},5000);
  child.on('error',()=>finish(Error('CMS_UNAVAILABLE')));child.stdin.on('error',()=>{});
  child.stdout.on('data',b=>{bytes+=b.length;if(bytes>65536){child.kill('SIGKILL');finish(Error('CMS_RESPONSE_LIMIT'));}else parts.push(b);});
  child.on('close',code=>finish(code===0?null:Error('CMS_FAILED')));child.stdin.end(raw);
 });}};
}
