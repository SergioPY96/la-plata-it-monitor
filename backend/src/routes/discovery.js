import express,{Router} from 'express';
import {createHash} from 'node:crypto';
import {createDiscoveryService} from '../inventory/discovery.js';
import {createInventoryAdmin} from '../inventory/admin.js';
import {id,InventoryError} from '../inventory/validation.js';
import {DiagnosticError} from '../diagnostics/errors.js';
import {branchesCors} from '../middleware/branches-cors.js';
import {PATHS,STREAMING_CHANNELS_PATH} from '../adapters/recorders/hikvision/transport.js';
const diagnosticPaths=new Set([...Object.values(PATHS),STREAMING_CHANNELS_PATH]);
export function detectionDiagnostic(error){
 if(!['identity','channels','storage'].includes(error.stage))return undefined;
 const categories=['normal','timeout','no_connection','authentication','unsupported','invalid_response','device_error','tls','security_unavailable','configuration'];
 return {stage:error.stage,response_received:typeof error.response_received==='boolean'?error.response_received:null,attempts:(Array.isArray(error.attempts)?error.attempts:[]).slice(0,7).filter(a=>diagnosticPaths.has(a.path)&&categories.includes(a.category)&&['identity','channels','storage'].includes(a.stage)).map(a=>({path:a.path,stage:a.stage,category:a.category,...(typeof a.response_received==='boolean'?{response_received:a.response_received}:{}),...(Number.isFinite(a.duration_ms)&&a.duration_ms>=0&&a.duration_ms<=60000?{duration_ms:a.duration_ms}:{}),...(Number.isInteger(a.http_status)&&a.http_status>=100&&a.http_status<=599?{http_status:a.http_status}:{})}))};
}
export function createDiscoveryRouter({database,allowedOrigins,inventoryAdmin=createInventoryAdmin(),discoveryService=createDiscoveryService(database)}={}){
 const router=Router();
 router.use((req,_res,next)=>/^\/(?:inventory\/(?:detections(?:\/[^/]+\/confirm)?|discovery-targets)|devices\/[^/]+\/replace)\/?$/.test(req.path)?next():next('router'));
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(branchesCors(allowedOrigins,{methods:['GET','POST'],allowedHeaders:['Accept','Content-Type','Authorization']}));
 router.use((req,res,next)=>req.method==='OPTIONS'?next():inventoryAdmin.require(req,res,next));
 router.use(express.json({limit:'4kb',strict:true}));
 router.use((req,_res,next)=>{if(Object.keys(req.query).length)throw new DiagnosticError('configuration','No se admiten parámetros de consulta.',400);next();});
 const actor=req=>createHash('sha256').update(req.get('Authorization')||'').digest('hex');
 router.get('/inventory/discovery-targets',async(_req,res)=>res.json(discoveryService.availableTargets()));
 router.post('/inventory/detections',async(req,res)=>res.json(await discoveryService.detect(req.body,actor(req))));
 router.post('/inventory/detections/:previewId/confirm',async(req,res)=>res.status(201).json(await discoveryService.confirm(req.params.previewId,req.body,actor(req))));
 router.post('/devices/:id/replace',async(req,res)=>{const body=req.body;if(!body||typeof body!=='object'||Object.keys(body).some(k=>!['name','confirm','preview_id','auto_monitor','enable_branch'].includes(k)))throw new DiagnosticError('configuration','Confirmación no válida.',400);res.status(201).json(await discoveryService.confirm(body.preview_id,{name:body.name,confirm:body.confirm,...(body.auto_monitor!==undefined?{auto_monitor:body.auto_monitor}:{}),...(body.enable_branch!==undefined?{enable_branch:body.enable_branch}:{})},actor(req),id(req.params.id)));});
 router.use((error,_req,res,_next)=>{
  if(error instanceof DiagnosticError)return res.status(error.status).json({error:error.message,category:error.category,...(detectionDiagnostic(error)?{diagnostic:detectionDiagnostic(error)}:{}),...(['challenge_invalid','credentials_rejected','access_denied'].includes(error.authentication_reason)?{authentication_reason:error.authentication_reason}:{})});
  if(error instanceof InventoryError)return res.status(error.status).json({error:error.message});
  if(error.code==='23505')return res.status(409).json({error:'Ya existe un dispositivo activo o este reemplazo fue registrado.',category:'conflict'});
  if(error.type==='entity.too.large')return res.status(413).json({error:'Formulario demasiado grande.'});
  if(error.status===400||error instanceof SyntaxError)return res.status(400).json({error:'Solicitud no válida.'});
  res.status(503).json({error:'No se pudo completar la detección o el registro seguro.'});
 });return router;
}
