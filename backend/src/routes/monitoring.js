import {createRecordingMonitoring} from '../monitoring/recording-service.js';
import express,{Router} from 'express';
import { createInventoryAdmin } from '../inventory/admin.js';
import { DiagnosticError } from '../diagnostics/errors.js';
import { branchesCors } from '../middleware/branches-cors.js';
import { id } from '../inventory/validation.js';
import {requireConfigurationVersion} from '../monitoring/configuration-version.js';
export function createMonitoringRouter({monitoringService,allowedOrigins,inventoryAdmin=createInventoryAdmin(),recordingMonitoring}) {
  const router=Router();
  router.use((req,_res,next)=>req.path==='/monitoring'||req.path.startsWith('/monitoring/')?next():next('router'));
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.use(branchesCors(allowedOrigins,{methods:['GET','POST','PATCH'],allowedHeaders:['Accept','Content-Type','Authorization','If-Match','Idempotency-Key']}));
  router.use((req,res,next)=>req.method==='OPTIONS'?next():inventoryAdmin.require(req,res,next));
  router.use(express.json({limit:'2kb',strict:true}));
  router.use((req,_res,next)=>{if(Object.keys(req.query).length)throw new DiagnosticError('configuration','No se admiten parámetros adicionales.',400);next();});
  router.get('/monitoring/recordings/:id',async(req,res)=>res.json(await recordingMonitoring.status(id(req.params.id))));
  router.patch('/monitoring/recordings/:id',async(req,res)=>res.json(await recordingMonitoring.configure(id(req.params.id),req.body)));
  router.get('/monitoring/runtime',async(_req,res)=>res.json({runtime:await (monitoringService.getRuntime?.()??monitoringService.runtime())}));
  router.get('/monitoring/global-interval',async(_req,res)=>res.json(await monitoringService.globalIntervals.status()));
  router.post('/monitoring/global-interval/preview',async(req,res)=>res.json(await monitoringService.globalIntervals.preview(req.body)));
  router.post('/monitoring/global-interval/apply',async(req,res)=>res.json(await monitoringService.globalIntervals.apply(req.body)));
  router.post('/monitoring/global-interval/:id/revert',async(req,res)=>{
    if(!/^[0-9a-f-]{36}$/.test(req.params.id))throw new DiagnosticError('configuration','Operación no válida.',400);
    res.json(await monitoringService.globalIntervals.revert(req.params.id,req.body));
  });
  router.post('/monitoring/runtime',async(req,res)=>{
    const body=req.body;
    if(!body||Object.keys(body).length!==2||typeof body.enabled!=='boolean'||body.confirm!==(body.enabled?'ACTIVATE_AUTOMATIC_MONITORING':'PAUSE_AUTOMATIC_MONITORING'))throw new DiagnosticError('configuration','Confirme explícitamente la activación o pausa del programador.',400);
    res.json(await monitoringService.setRuntime(body.enabled));
  });
  router.get('/monitoring/devices/:id',async(req,res)=>res.json(await monitoringService.status(id(req.params.id))));
  router.get('/monitoring/devices/:id/configuration',async(req,res)=>{
    const configuration=await monitoringService.configuration(id(req.params.id));
    res.set('ETag',configuration.version).set('Access-Control-Expose-Headers','ETag').json({configuration});
  });
  router.patch('/monitoring/devices/:id/configuration',async(req,res)=>{
    const ifMatch=requireConfigurationVersion(req.get('If-Match'),{required:true});
    const result=await monitoringService.configureDevice(id(req.params.id),req.body,{ifMatch,operationId:req.get('Idempotency-Key')});
    res.set('ETag',result.configuration.version).set('Idempotency-Replayed',String(result.replayed===true)).set('Access-Control-Expose-Headers','ETag, Idempotency-Replayed').json({configuration:result.configuration});
  });
  // Windows r5 retains its legacy request body. If a caller supplies If-Match,
  // it is always enforced; the pilot uses the mandatory conditional resource.
  router.patch('/monitoring/devices/:id',async(req,res)=>res.json(await monitoringService.configureDevice(id(req.params.id),req.body,{ifMatch:req.get('If-Match'),operationId:req.get('Idempotency-Key')})));
  router.patch('/monitoring/branches/:number',async(req,res)=>{
    if(!/^[1-9][0-9]?$/.test(req.params.number)||Number(req.params.number)>65)throw new DiagnosticError('configuration','Sucursal no válida.',400);
    res.json(await monitoringService.configureBranch(Number(req.params.number),req.body));
  });
  router.use((error,_req,res,_next)=>{
    if(error instanceof DiagnosticError&&error.status===412){
      const device=_req.originalUrl?.match(/\/monitoring\/devices\/([1-9]\d{0,18})(?:\/configuration)?$/)?.[1];
      console.warn(JSON.stringify({service:'LaPlataITMonitor',event:'monitoring_configuration_conflict',status:412,...(device?{device_id:device}:{})}));
    }
    if(error instanceof DiagnosticError)return res.status(error.status).json({error:error.message,category:error.category});
    if(error.status===400||error instanceof SyntaxError)return res.status(400).json({error:'Solicitud no válida.'});
    if(error.type==='entity.too.large')return res.status(413).json({error:'Solicitud demasiado grande.'});
    res.status(503).json({error:'El programador no está disponible. Revise la configuración y las migraciones del servidor.'});
  });
  return router;
}
