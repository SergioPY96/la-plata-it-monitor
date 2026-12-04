import {scrypt as derive,randomBytes,createHash,timingSafeEqual,createCipheriv,createDecipheriv} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(derive);
const options={N:131072,r:8,p:1,maxmem:192*1024*1024};
let hashing=false;
export const hash=value=>createHash('sha256').update(value).digest('hex');
export const secret=prefix=>prefix+'_'+randomBytes(32).toString('base64url');
export function passwordInput(value){if(typeof value!=='string'||Array.from(value).length<15||Array.from(value).length>128||Buffer.byteLength(value)>512)throw new Error('PASSWORD_POLICY');return value;}
async function derivePassword(password,salt){if(hashing)throw new Error('AUTH_BUSY');hashing=true;try{return await scrypt(password,salt,32,options);}finally{hashing=false;}}
export async function passwordHash(password){passwordInput(password);const salt=randomBytes(16);const key=await derivePassword(password,salt);try{return ['scrypt','131072','8','1',salt.toString('base64url'),key.toString('base64url')].join('$');}finally{key.fill(0);}}
export async function passwordMatches(password,encoded){
 if(typeof password!=='string'||Buffer.byteLength(password)>512)return false;
 const parts=String(encoded).split('$');if(parts.length!==6||parts.slice(0,4).join('$')!=='scrypt$131072$8$1'||! /^[A-Za-z0-9_-]{22}$/.test(parts[4])||! /^[A-Za-z0-9_-]{43}$/.test(parts[5]))return false;
 const key=await derivePassword(password,Buffer.from(parts[4],'base64url'));try{return timingSafeEqual(key,Buffer.from(parts[5],'base64url'));}finally{key.fill(0);}
}
// Pending refresh replies must be recoverable after an interrupted rotation.
// They are encrypted, not recoverable from a token hash. The key stays server-side.
export function envelope(key,context){
 if(!Buffer.isBuffer(key)||key.length!==32||typeof context!=='string'||!context)throw Error('WRAP_KEY_REQUIRED');
 return {seal(value){const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);cipher.setAAD(Buffer.from(context));const raw=Buffer.from(JSON.stringify(value));try{const ciphertext=Buffer.concat([cipher.update(raw),cipher.final()]);return {nonce:nonce.toString('base64url'),data:ciphertext.toString('base64url'),tag:cipher.getAuthTag().toString('base64url')};}finally{raw.fill(0);}},open(value){const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(value.nonce,'base64url'));decipher.setAAD(Buffer.from(context));decipher.setAuthTag(Buffer.from(value.tag,'base64url'));const raw=Buffer.concat([decipher.update(Buffer.from(value.data,'base64url')),decipher.final()]);try{return JSON.parse(raw.toString());}finally{raw.fill(0);}}};
}
