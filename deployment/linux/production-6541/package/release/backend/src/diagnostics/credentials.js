import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';
import { readFile,realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DiagnosticError } from './errors.js';
import { targetIdentity } from './targets.js';
const unavailable=()=>new DiagnosticError('configuration','Las credenciales seguras no están disponibles. Revise la clave externa y la configuración del equipo.',503);
export function credentialInput(body) {
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||Object.keys(body).some(key=>!['username','password'].includes(key)))throw new DiagnosticError('configuration','Indique únicamente usuario y contraseña.',400);
  if(typeof body.username!=='string'||!body.username.trim()||body.username.length>128||/[\r\n:\x00]/.test(body.username)||typeof body.password!=='string'||!body.password||body.password.length>256||/[\r\n\x00]/.test(body.password))throw new DiagnosticError('configuration','Credenciales no válidas.',400);
  return {username:body.username,password:body.password};
}
export async function externalKey() {
  try {
    const location=process.env.ISAPI_CREDENTIAL_KEY_FILE;
    if(!location||!path.isAbsolute(location))throw unavailable();
    const resolved=await realpath(location),project=await realpath(fileURLToPath(new URL('../../../',import.meta.url)));
    const relative=path.relative(project,resolved);
    if(!relative||(!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative)))throw unavailable();
    const key=await readFile(resolved);
    if(key.length!==32)throw unavailable();return key;
  }catch{throw unavailable();}
}
export function createCredentialStore(database,{keyProvider=externalKey}={}) {
  async function keyData(){const key=await keyProvider();if(!Buffer.isBuffer(key)||key.length!==32)throw unavailable();return {key,reference:'isapi-aes256:'+createHash('sha256').update(key).digest('hex').slice(0,24)};}
  return {
    async save(device,target,body,client=database){
      const input=credentialInput(body),{key,reference}=await keyData(),nonce=randomBytes(12);
      const cipher=createCipheriv('aes-256-gcm',key,nonce);cipher.setAAD(Buffer.from(targetIdentity(target)));
      const plaintext=Buffer.from(JSON.stringify(input));
      let ciphertext;try{ciphertext=Buffer.concat([cipher.update(plaintext),cipher.final()]);}finally{plaintext.fill(0);}
      await client.query("INSERT INTO device_credentials(device_id,algorithm,ciphertext,nonce,auth_tag,key_reference) VALUES($1,'aes-256-gcm',$2,$3,$4,$5) ON CONFLICT(device_id) DO UPDATE SET algorithm=EXCLUDED.algorithm,ciphertext=EXCLUDED.ciphertext,nonce=EXCLUDED.nonce,auth_tag=EXCLUDED.auth_tag,key_reference=EXCLUDED.key_reference,created_at=now()",[device.id,ciphertext,nonce,cipher.getAuthTag(),reference]);
      return {configured:true};
    },
    async read(device,target,client=database){
      try{
        const {rows}=await client.query('SELECT algorithm,ciphertext,nonce,auth_tag,key_reference FROM device_credentials WHERE device_id=$1',[device.id]);
        const row=rows[0],{key,reference}=await keyData();if(!row||row.key_reference!==reference||row.algorithm!=='aes-256-gcm')throw unavailable();
        const decipher=createDecipheriv('aes-256-gcm',key,row.nonce);decipher.setAAD(Buffer.from(targetIdentity(target)));decipher.setAuthTag(row.auth_tag);
        const plaintext=Buffer.concat([decipher.update(row.ciphertext),decipher.final()]);
        try{return credentialInput(JSON.parse(plaintext.toString('utf8')));}finally{plaintext.fill(0);}
      }catch{throw unavailable();}
    }
  };
}
