import {createRecordingMonitoring} from '../monitoring/recording-service.js';
import express,{Router} from 'express';
import { createInventoryAdmin } from '../inventory/admin.js';
import { DiagnosticError } from '../diagnostics/errors.js';
import { branchesCors } from '../middleware/branches-cors.js';
import { id } from '../inventory/validation.js';
export function createMonitoringRouter({monitoringService,allowedOrigins,inventoryAdmin=createInventoryAdmin(),recordingMonitoring}) {
  const router=Router();
  router.use((req,_res,next)=>req.path==='/monitoring'||req.path.startsWith('/monitoring/')?next():next('router'));
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.use(branchesCors(allowedOrigins,{methods:['GET','POST','PATCH'],allowedHeaders:['Accept','Content-Type','Authorization']}));
  router.use((req,res,next)=>req.method==='OPTIONS'?next():inventoryAdmin.require(req,res,next));
  router.use(express.json({limit:'2kb',strict:true}));
  router.use((req,_res,next)=>{if(Object.keys(req.query).length)throw new DiagnosticError('configuration','No se admiten parámetros adicionales.',400);next();});
  router.get('/monitoring/recordings/:id',async(req,res)=>res.json(await recordingMonitoring.status(id(req.params.id))));
  router.patch('/monitoring/recordings/:id',async(req,res)=>res.json(await recordingMonitoring.configure(id(req.params.id),req.body)));
  router.get('/monitoring/runtime',async(_req,res)=>res.json({runtime:await (monitoringService.getRuntime?.()??monitoringService.runtime())}));
  router.post('/monitoring/runtime',async(req,res)=>{
    const body=req.body;
    if(!body||Object.keys(body).length!==2||typeof body.enabled!=='boolean'||body.confirm!==(body.enabled?'ACTIVATE_AUTOMATIC_MONITORING':'PAUSE_AUTOMATIC_MONITORING'))throw new DiagnosticError('configuration','Confirme explícitamente la activación o pausa del programador.',400);
    res.json(await monitoringService.setRuntime(body.enabled));
  });
  router.get('/monitoring/devices/:id',async(req,res)=>res.json(await monitoringService.status(id(req.params.id))));
  router.patch('/monitoring/devices/:id',async(req,res)=>res.json(await monitoringService.configureDevice(id(req.params.id),req.body)));
  router.patch('/monitoring/branches/:number',async(req,res)=>{
    if(!/^[1-9][0-9]?$/.test(req.params.number)||Number(req.params.number)>65)throw new DiagnosticError('configuration','Sucursal no válida.',400);
    res.json(await monitoringService.configureBranch(Number(req.params.number),req.body));
  });
  router.use((error,_req,res,_next)=>{
    if(error instanceof DiagnosticError)return res.status(error.status).json({error:error.message,category:error.category});
    if(error.status===400||error instanceof SyntaxError)return res.status(400).json({error:'Solicitud no válida.'});
    if(error.type==='entity.too.large')return res.status(413).json({error:'Solicitud demasiado grande.'});
    res.status(503).json({error:'El programador no está disponible. Revise la configuración y las migraciones del servidor.'});
  });
  return router;
}
