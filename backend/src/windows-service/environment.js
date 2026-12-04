import {readFile,realpath,access} from 'node:fs/promises';
import path from 'node:path';
import {parse} from 'dotenv';
export const serviceEnvironmentKeys=['NODE_ENV','HOST','PORT','PGHOST','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','PGSSL','PGSSL_CA_FILE','CORS_ALLOWED_ORIGINS','TLS_CERT_FILE','TLS_KEY_FILE','INVENTORY_ADMIN_TOKEN_SHA256','ISAPI_CREDENTIAL_KEY_FILE','ISAPI_ALLOWED_TARGETS','ISAPI_DISCOVERY_TARGETS','ISAPI_CHANNEL_EVIDENCE_ENABLED','ISAPI_CHANNEL_EVIDENCE_UNTIL','LAPLATA_READER_CONFIG','LAPLATA_READER_CONFIG_SHA256'];
const invalid=()=>Object.assign(new Error('Configuración externa del servicio no disponible o no segura.'),{category:'service_configuration'});
const outside=(root,file)=>{const relative=path.relative(root,file);return relative&&relative.startsWith('..'+path.sep)||path.isAbsolute(relative);};
export async function loadServiceEnvironment(configPath,releaseRoot){
 try{
  if(!path.isAbsolute(configPath)||configPath.startsWith('\\\\'))throw invalid();
  const root=await realpath(releaseRoot),configFile=await realpath(configPath);
  if(!outside(root,configFile))throw invalid();
  let hasDotenv=false;try{await access(path.join(root,'.env'));hasDotenv=true;}catch(error){if(error.code!=='ENOENT')throw invalid();}if(hasDotenv)throw invalid();
  const source=await readFile(configFile,'utf8');if(source.length>8192)throw invalid();
  const config=JSON.parse(source);if(!config||Array.isArray(config)||Object.keys(config).length!==1||typeof config.environmentFile!=='string'||!path.isAbsolute(config.environmentFile)||config.environmentFile.startsWith('\\\\'))throw invalid();
  const envPath=await realpath(config.environmentFile);if(!outside(root,envPath)||path.dirname(envPath)!==path.dirname(configFile))throw invalid();
  const content=await readFile(envPath,'utf8');if(content.length>65536)throw invalid();
  const values=parse(content);if(Object.keys(values).some(k=>!serviceEnvironmentKeys.includes(k)))throw invalid();
  if(values.ISAPI_CHANNEL_EVIDENCE_ENABLED!==undefined&&!['true','false'].includes(values.ISAPI_CHANNEL_EVIDENCE_ENABLED))throw invalid();
  if(values.ISAPI_CHANNEL_EVIDENCE_ENABLED==='true'){
    const until=values.ISAPI_CHANNEL_EVIDENCE_UNTIL,expires=typeof until==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(until)?Date.parse(until):NaN;
    if(!Number.isFinite(expires)||expires-Date.now()>86400000)throw invalid();
  }
  for(const key of ['HOST','PORT','PGHOST','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','PGSSL','CORS_ALLOWED_ORIGINS','TLS_CERT_FILE','TLS_KEY_FILE','INVENTORY_ADMIN_TOKEN_SHA256','ISAPI_CREDENTIAL_KEY_FILE'])if(!values[key]||/REEMPLAZAR|REVISAR_/.test(values[key]))throw invalid();
  if(Boolean(values.LAPLATA_READER_CONFIG)!==Boolean(values.LAPLATA_READER_CONFIG_SHA256)||values.LAPLATA_READER_CONFIG&&!/^[a-fA-F0-9]{64}$/.test(values.LAPLATA_READER_CONFIG_SHA256))throw invalid();
  if(values.NODE_ENV!=='production'||!/^\d+$/.test(values.PORT)||Number(values.PORT)<1||Number(values.PORT)>65535||!['true','false'].includes(values.PGSSL)||values.PGSSL==='false'&&!['127.0.0.1','localhost','::1'].includes(values.PGHOST))throw invalid();
  if(!/^[a-fA-F0-9]{64}$/.test(values.INVENTORY_ADMIN_TOKEN_SHA256))throw invalid();
  for(const name of ['TLS_CERT_FILE','TLS_KEY_FILE','ISAPI_CREDENTIAL_KEY_FILE','PGSSL_CA_FILE','LAPLATA_READER_CONFIG'])if(values[name]){if(!path.isAbsolute(values[name])||values[name].startsWith('\\\\')||!outside(root,await realpath(values[name]))||path.dirname(await realpath(values[name]))!==path.dirname(configFile))throw invalid();}
  return Object.fromEntries(serviceEnvironmentKeys.map(k=>[k,values[k]??(k==='ISAPI_CHANNEL_EVIDENCE_ENABLED'?'false':['ISAPI_ALLOWED_TARGETS','ISAPI_DISCOVERY_TARGETS'].includes(k)?'[]':'')]));
 }catch{throw invalid();}
}
