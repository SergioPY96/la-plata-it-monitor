import { normalizeBackendUrl } from './backend-config.js';
export class InventoryApiError extends Error { constructor(status,message,category){super(message);this.status=status;this.category=category;} }
export function inventoryUrl(base,path,policy) {
  const url=normalizeBackendUrl(base,policy);
  if(!url)throw new InventoryApiError(0,'Configurá el servidor central.');
  return `${url.endsWith('/api')?url:url+'/api'}${path}`;
}
export function createInventoryApi({fetchImpl=globalThis.fetch,policy,timeoutMs=10000}={}) {
  return async(base,path,{method='GET',body,token='',signal,timeoutMs:requestTimeoutMs=timeoutMs}={})=>{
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
        let category;try{category=(await response.json()).category;}catch{}
        const diagnosticMessages={target_not_authorized:'Este destino no esta autorizado en Ubuntu para esa sucursal, protocolo y puerto. Consulte el destino aprobado antes de ingresar credenciales.',database_unavailable:'PostgreSQL no está disponible. No se iniciarán nuevas verificaciones hasta recuperar el acceso seguro.',credentials_unavailable:'La clave externa de credenciales seguras no está disponible; el monitoreo está bloqueado.',security_unavailable:'La configuración de seguridad del servidor no está disponible; el monitoreo está bloqueado.',configuration_unavailable:'La configuración persistente del programador no está disponible. Revise las migraciones.',configuration:'Revise el destino autorizado, protocolo, puerto y credenciales seguras del servidor.',busy:'Ya hay verificaciones en curso. Consulte el historial y vuelva a intentar.',authentication:'El DVR rechazó la autenticación.',preview_expired:'La vista previa expiró. Detecte nuevamente antes de registrar.',no_connection:'No se pudo conectar con el DVR autorizado.',timeout:'Se agotó el tiempo de la consulta manual.',tls:'No se pudo validar el certificado del DVR.',invalid_response:'El DVR devolvió información no interpretable.',unsupported:'El equipo no admite la consulta solicitada.'};
        throw new InventoryApiError(response.status,(Object.hasOwn(diagnosticMessages,category)?diagnosticMessages[category]:undefined)||messages[response.status]||'El servidor no pudo completar la operación.',Object.hasOwn(diagnosticMessages,category)?category:undefined);
      }
      let result;try{result=await response.json();}catch{throw new InventoryApiError(0,'Respuesta de inventario no válida.');}
      if(!result||typeof result!=='object'||Array.isArray(result))throw new InventoryApiError(0,'Respuesta de inventario no válida.');
      return result;
    }catch(error){
      if(error instanceof InventoryApiError)throw error;
      throw new InventoryApiError(0,'No se pudo conectar al inventario. Verificá el servidor y volvé a intentar.');
    }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  };
}
