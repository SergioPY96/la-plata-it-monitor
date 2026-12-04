import express,{Router} from 'express';
import { createDiagnosticService } from '../diagnostics/service.js';
import { recordingPeriod } from '../adapters/recorders/hikvision/recordings.js';
import { DiagnosticError } from '../diagnostics/errors.js';
import { createInventoryAdmin } from '../inventory/admin.js';
import { branchesCors } from '../middleware/branches-cors.js';
import { id } from '../inventory/validation.js';
export function createDiagnosticsRouter({database,allowedOrigins,inventoryAdmin=createInventoryAdmin(),diagnosticService=createDiagnosticService(database)}={}) {
  const router=Router();
  router.use((req,_res,next)=>/^\/devices\/[^/]+\/(?:diagnostics|diagnostic-overview|checks|credentials|recordings|recording-checks|channel-evidence)\/?$/.test(req.path)?next():next('router'));
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.use(branchesCors(allowedOrigins,{methods:['GET','POST'],allowedHeaders:['Accept','Content-Type','Authorization']}));
  router.use((req,res,next)=>req.method==='OPTIONS'?next():inventoryAdmin.require(req,res,next));
  router.use(express.json({limit:'4kb',strict:true}));
  router.get('/devices/:id/channel-evidence',(req,res)=>{
    if(Object.keys(req.query).some(k=>!['limit','offset'].includes(k)))throw new DiagnosticError('configuration','Paginación no válida.',400);
    const integer=(v,f,max,min)=>{if(v===undefined)return f;if(typeof v!=='string'||!/^\d+$/.test(v)||Number(v)<min||Number(v)>max)throw new DiagnosticError('configuration','Paginación no válida.',400);return Number(v);};
    res.json(diagnosticService.channelEvidence(id(req.params.id),{limit:integer(req.query.limit,20,50,1),offset:integer(req.query.offset,0,2147483647,0)}));
  });
  router.get('/devices/:id/diagnostic-overview',async(req,res)=>{if(Object.keys(req.query).length)throw new DiagnosticError('configuration','No se admiten destinos ni consultas adicionales.',400);res.json(await diagnosticService.overview(id(req.params.id)));});
  router.post('/devices/:id/credentials',async(req,res)=>res.json(await diagnosticService.configureCredentials(id(req.params.id),req.body)));
  router.post('/devices/:id/diagnostics',async(req,res)=>{
    if(!req.body||Object.keys(req.body).length!==1||req.body.confirm!=='RUN_MANUAL_ISAPI')throw new DiagnosticError('configuration','Confirme explícitamente la verificación manual.',400);
    if(Object.keys(req.query).length)throw new DiagnosticError('configuration','No se admiten destinos ni parámetros de consulta.',400);
    res.json(await diagnosticService.run(id(req.params.id)));
  });
  router.post('/devices/:id/recordings',async(req,res)=>{
    if(!req.body||Object.keys(req.body).some(key=>!['confirm','period'].includes(key))||req.body.confirm!=='RUN_MANUAL_RECORDINGS'||Object.keys(req.query).length)throw new DiagnosticError('configuration','Confirme la búsqueda manual sin destinos ni parámetros adicionales.',400);
        const period=req.body.period===undefined?'15m':req.body.period;recordingPeriod(period);
    res.json(await diagnosticService.runRecordings(id(req.params.id),{period}));
  });
  router.get(['/devices/:id/checks','/devices/:id/recording-checks'],async(req,res)=>{
    if(Object.keys(req.query).some(key=>!['limit','offset'].includes(key)))throw new DiagnosticError('configuration','Paginación no válida.',400);
    const number=(value,fallback,max,min)=>{if(value===undefined)return fallback;if(typeof value!=='string'||!/^\d+$/.test(value)||Number(value)<min||Number(value)>max)throw new DiagnosticError('configuration','Paginación no válida.',400);return Number(value);};
    res.json(await diagnosticService[/\/recording-checks\/?$/.test(req.path)?'recordingHistory':'history'](id(req.params.id),{limit:number(req.query.limit,20,100,1),offset:number(req.query.offset,0,2147483647,0)}));
  });
  router.use((error,_req,res,_next)=>{
    if(error instanceof DiagnosticError)return res.status(error.status).json({error:error.message,category:error.category});
    if(error.status===400||error instanceof SyntaxError)return res.status(400).json({error:'Solicitud no válida.'});
    if(error.type==='entity.too.large')return res.status(413).json({error:'Solicitud demasiado grande.'});
    res.status(503).json({error:'No se pudo completar la operación segura de diagnóstico. Revise la configuración del servidor.'});
  });
  return router;
}
