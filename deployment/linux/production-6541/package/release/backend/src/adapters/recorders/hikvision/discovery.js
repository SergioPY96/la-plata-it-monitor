import {runHikvisionDiagnostic} from './index.js';
import {parsePayload} from './parse.js';
import {PATHS} from './transport.js';
import {DiagnosticError} from '../../../diagnostics/errors.js';
export async function detectHikvision({transport,signal,credentials}){
 let info,authenticated=false;
 const authFailure=(category,message)=>Object.assign(new DiagnosticError(category,message,400),{authentication_reason:diagnostic.attempts.find(a=>a.authentication_reason)?.authentication_reason});
 const diagnostic=await runHikvisionDiagnostic({signal,secrets:[credentials.username,credentials.password],transport:{async get(path){const response=await transport.get(path);if(response.authenticated===true)authenticated=true;if(path===PATHS.info)info=parsePayload(response.body).DeviceInfo;return response;}}});
 if(diagnostic.device.state!=='normal'||!authenticated)throw authFailure(diagnostic.device.category||'authentication','No se pudo validar identidad y autenticación del equipo.');
 const communication=[diagnostic.category,diagnostic.channels_category,diagnostic.storage.category].find(c=>['authentication','no_connection','timeout','tls'].includes(c));
 if(communication)throw authFailure(communication,'La detección no pudo completarse de forma confiable.');
 const safe=value=>typeof value==='string'&&value.trim().length<=160&&/^[a-zA-Z0-9 ._,()/+-]+$/.test(value.trim())&&![credentials.username,credentials.password].some(secret=>value.includes(secret))?value.trim():null;
 const model=safe(info?.model);if(!model)throw new DiagnosticError('invalid_response','Modelo no interpretable.',400);
 const manufacturer=safe(info.manufacturer);
 if(manufacturer&&!/hikvision/i.test(manufacturer))throw new DiagnosticError('unsupported','El fabricante informado no corresponde al adaptador Hikvision.',400);
 const channels=!diagnostic.channels_category?diagnostic.channels.map(c=>({number:c.number})):[];
 return {authentication_verified:true,isapi_verified:true,manufacturer:manufacturer||'Hikvision',manufacturer_source:manufacturer?'device_info':'isapi_adapter',model,firmware_version:safe(info.firmwareVersion),channel_count:channels.length||null,channel_capacity:channels.length?Math.max(...channels.map(c=>c.number)):null,channels,storage:diagnostic.storage,channels_category:diagnostic.channels_category||null,attempts:diagnostic.attempts};
}
