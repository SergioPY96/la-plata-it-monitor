import { normalizeBackendUrl } from './backend-config.js';
import {clientFetch} from './persistent-auth-bridge.js';
import {getRuntimePolicy} from './runtime-policy.js';
import {createNativeReader,readerPath,readerError} from './reader-native.js';
export class InventoryApiError extends Error { constructor(status,message,category,diagnostic){super(message);this.status=status;this.category=category;this.diagnostic=diagnostic;} }
export function inventoryUrl(base,path,policy) {
  const url=normalizeBackendUrl(base,policy);
  if(!url)throw new InventoryApiError(0,'Configurá el servidor central.');
  return `${url.endsWith('/api')?url:url+'/api'}${path}`;
}
export function createInventoryApi({fetchImpl=clientFetch,policy=getRuntimePolicy(),reader=createNativeReader({policy}),timeoutMs=10000}={}) {
  return async(base,path,{method='GET',body,token='',signal,timeoutMs:requestTimeoutMs=timeoutMs}={})=>{
    if(policy.development===true){if(method!=='GET'||/^\/admin(?:\/|$)/.test(path))throw new InventoryApiError(403,'Desarrollo en modo de solo lectura. Operación bloqueada.','development_read_only');token='';}
    if(policy.development===true){
      if(!readerPath(path))throw new InventoryApiError(403,'Consulta fuera del alcance de lectura.','development_read_only');
      if(reader.available){
        if(signal?.aborted)throw new InventoryApiError(0,'Consulta cancelada.','reader_unavailable');
        try{const result=await reader.get(base,path);if(signal?.aborted)throw 'READER_CANCELLED';return result;}
        catch(code){const error=readerError(typeof code==='string'?code:'READER_UNAVAILABLE');const publicRead=/^\/(?:health|branches|dashboard(?:\/|\?|$)|inventory\/access|devices(?:\?|$|\/[1-9]\d*(?:\/channels)?(?:\?|$)))/.test(path);if(!(error.category==='reader_not_configured'&&publicRead))throw new InventoryApiError(error.status,error.message,error.category);}
      }
    }
    const controller=new AbortController();
    const abort=()=>controller.abort();
    if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,requestTimeoutMs);
    try{
      const headers={Accept:'application/json'};
      if(body!==undefined)headers['Content-Type']='application/json';
      if(token)headers.Authorization=`Bearer ${token}`;
      const response=await fetchImpl(inventoryUrl(base,path,policy),{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error',mode:'cors'});
      if(!response.ok){
        const messages={400:'Revisá los campos, la capacidad del DVR y que la cámara sea de la misma sucursal.',401:'La autorización administrativa no es válida.',403:'Operación no autorizada. Verificá HTTPS y el origen permitido.',404:'El dispositivo o canal ya no está disponible.',409:'Hay un registro duplicado o una asociación que impide el cambio.',413:'El formulario es demasiado grande.',503:'El inventario o la edición no están disponibles en el servidor.'};
        let category,authReason,diagnostic;try{const data=await response.json();if(response.status===403&&data.error==='Origen no autorizado.')throw new InventoryApiError(403,'El origen de esta ventana no está autorizado por CORS.','cors');category=data.category;authReason=data.authentication_reason;diagnostic=data.diagnostic;}catch(error){if(error instanceof InventoryApiError)throw error;}
        const authMessages={challenge_invalid:'No se pudo negociar HTTP Digest con el DVR. Las credenciales no fueron enviadas; revise la compatibilidad del equipo.',credentials_rejected:'El DVR rechazó las credenciales o restringió la cuenta. Revise usuario, contraseña y estado de la cuenta antes de intentar nuevamente.',access_denied:'El DVR denegó el acceso. Revise los permisos ISAPI y las restricciones de la cuenta.'};
        const diagnosticMessages={OPERATION_CANCELLED:'Operación cancelada. No se realizaron cambios.',ADMIN_REQUIRED:'Iniciá sesión administrativa para realizar esta operación.',SESSION_REJECTED:'El servidor rechazó la sesión administrativa. Volvé a iniciar sesión.',REFRESH_REJECTED:'La autorización renovable fue revocada o ya no es válida.',LAB_SCOPE_ONLY:'Este laboratorio solo admite destinos simulados 192.0.2.1–254; no consulta equipos reales.',CONNECTION_UNAVAILABLE:'El backend local de laboratorio no está disponible; se conservan los datos anteriores.',target_not_authorized:'Este destino no esta autorizado en Ubuntu para esa sucursal, protocolo y puerto. Consulte el destino aprobado antes de ingresar credenciales.',database_unavailable:'PostgreSQL no está disponible. No se iniciarán nuevas verificaciones hasta recuperar el acceso seguro.',credentials_unavailable:'La clave externa de credenciales seguras no está disponible; el monitoreo está bloqueado.',security_unavailable:'La configuración de seguridad del servidor no está disponible; el monitoreo está bloqueado.',configuration_unavailable:'La configuración persistente del programador no está disponible. Revise las migraciones.',configuration:'Revise el destino autorizado, protocolo, puerto y credenciales seguras del servidor.',busy:'Ya hay verificaciones en curso. Consulte el historial y vuelva a intentar.',authentication:'El DVR rechazó la autenticación.',preview_expired:'La vista previa expiró. Detecte nuevamente antes de registrar.',no_connection:'No se pudo conectar con el DVR autorizado.',timeout:'Se agotó el tiempo de la consulta manual.',tls:'No se pudo validar el certificado del DVR.',invalid_response:'El DVR devolvió información no interpretable.',unsupported:'El equipo no admite la consulta solicitada.'};
        throw new InventoryApiError(response.status,(category==='authentication'&&Object.hasOwn(authMessages,authReason)?authMessages[authReason]:Object.hasOwn(diagnosticMessages,category)?diagnosticMessages[category]:undefined)||messages[response.status]||'El servidor no pudo completar la operación.',Object.hasOwn(diagnosticMessages,category)?category:undefined,diagnostic);
      }
      let result;try{result=await response.json();}catch{throw new InventoryApiError(0,'Respuesta de inventario no válida.');}
      if(!result||typeof result!=='object'||Array.isArray(result))throw new InventoryApiError(0,'Respuesta de inventario no válida.');
      return result;
    }catch(error){
      if(error instanceof InventoryApiError)throw error;
      throw new InventoryApiError(0,'No se pudo conectar al inventario. El navegador no distingue entre CORS, TLS y red; revise el origen de la ventana y el diagnóstico HTTPS.','network_or_cors_tls');
    }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  };
}
