import https from 'node:https';
import {randomUUID} from 'node:crypto';
import express from 'express';
const events=new Set(['service_starting','service_started','service_stopping','service_stopped','service_fatal','service_stop_timeout','readiness_changed']);
const reasons=new Set(['database_unavailable','credentials_unavailable','security_unavailable','configuration_unavailable','configuration_stale','service_configuration','listen_failed','fatal','stopping']);
export function serviceLogger(write=line=>process.stdout.write(line+'\n')){
 const instance=randomUUID();return(event,fields={})=>{const row={at:new Date().toISOString(),service:'LaPlataITMonitor',instance,pid:process.pid,event:events.has(event)?event:'service_fatal'};if(reasons.has(fields.reason))row.reason=fields.reason;if(['active','paused','disabled','blocked','starting','stopped'].includes(fields.scheduler_status))row.scheduler_status=fields.scheduler_status;if(typeof fields.ready==='boolean')row.ready=fields.ready;try{write(JSON.stringify(row));}catch{/* No imprimir excepción ni secretos si falla el destino del log. */}};
}
export async function defaultServiceDependencies(){
 const [app,env,tls,control,admin,cors,middleware]=await Promise.all([import('../app.js'),import('../config/env.js'),import('../config/tls.js'),import('../monitoring/control.js'),import('../inventory/admin.js'),import('../config/cors.js'),import('../middleware/branches-cors.js')]);
 return {createApp:app.createApp,getServerConfig:env.getServerConfig,getTlsOptions:tls.getTlsOptions,securityCheck:control.monitoringSecurityCheck,inventoryAdmin:admin.createInventoryAdmin({production:true}),allowedOrigins:cors.getAllowedOrigins(),branchesCors:middleware.branchesCors};
}
export async function startServiceBackend({dependencies,log=serviceLogger(),heartbeatMs=30000,stopTimeoutMs=40000}={}){
 dependencies??=await defaultServiceDependencies();
 let app,server,timer,stopping=false,closing,lastState;
 const {createApp,getServerConfig,getTlsOptions,securityCheck,inventoryAdmin,allowedOrigins,branchesCors}=dependencies;
 log('service_starting');
 async function readiness(){
  if(stopping)return {ready:false,reason:'stopping'};
  try{await app.locals.database.query('SELECT 1');}catch{return {ready:false,reason:'database_unavailable'};}
  try{await securityCheck();}catch(error){return {ready:false,reason:reasons.has(error.category)?error.category:'security_unavailable'};}
  let runtime;try{runtime=await app.locals.monitoring.getRuntime();}catch{return {ready:false,reason:'configuration_unavailable'};}
  if(runtime.error||!['active','paused','disabled'].includes(runtime.status))return {ready:false,reason:reasons.has(runtime.reason)?runtime.reason:'configuration_unavailable',scheduler_status:'blocked'};
  return {ready:true,scheduler_status:runtime.status};
 }
 async function observe(){const state=await readiness();const key=JSON.stringify(state);if(key!==lastState){lastState=key;log('readiness_changed',state);}return state;}
 async function stop(){
  if(closing)return closing;stopping=true;clearInterval(timer);log('service_stopping');
  closing=(async()=>{
   let deadline;try{
    await Promise.race([(async()=>{await app?.locals.onboarding?.stop();return Promise.all([app?.locals.monitoring.stop(),new Promise(resolve=>{if(!server?.listening)return resolve();server.close(resolve);server.closeIdleConnections?.();})]).then(()=>app?.locals.database.end());})(),new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('Deadline')),stopTimeoutMs);})]);
    log('service_stopped');return true;
   }catch{server?.closeAllConnections?.();log('service_stop_timeout');return false;}finally{clearTimeout(deadline);}
  })();return closing;
 }
 try{
  const tls=getTlsOptions();if(!tls)throw Error('TLS required');
  const config=getServerConfig();app=createApp();
  const shell=express(),router=express.Router();
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.use(branchesCors(allowedOrigins,{allowedHeaders:['Accept','Authorization']}));
  router.use((req,res,next)=>req.method==='OPTIONS'?next():inventoryAdmin.require(req,res,next));
  router.get('/health',async(req,res)=>{if(Object.keys(req.query).length)return res.status(400).json({error:'No se admiten parámetros.'});const state=await readiness();res.status(state.ready?200:503).json({service:'la-plata-it-monitor',...state});});
  shell.use('/api/service',router);shell.use(app);
  server=https.createServer(tls,shell);server.requestTimeout=30000;server.headersTimeout=15000;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(config.port,config.host,()=>{server.removeListener('error',reject);resolve();});});
  server.on('error',()=>{log('service_fatal',{reason:'listen_failed'});void stop().then(()=>process.exitCode=1);});
  await app.locals.onboarding?.start();await app.locals.monitoring.start();await observe();
  timer=setInterval(()=>void observe().catch(()=>log('readiness_changed',{ready:false,reason:'configuration_unavailable'})),heartbeatMs);timer.unref?.();
  log('service_started');return {server,readiness,stop};
 }catch{log('service_fatal',{reason:'service_configuration'});await stop();throw Object.assign(new Error('El servicio no pudo iniciar de forma segura.'),{category:'service_configuration'});}
}