import express,{Router} from 'express';
import {createNotificationService,notificationFilters,notificationReadInput} from '../notifications/service.js';
import {createInventoryAdmin} from '../inventory/admin.js';
import {InventoryError,id} from '../inventory/validation.js';
import {branchesCors} from '../middleware/branches-cors.js';
export function createNotificationsRouter({database,allowedOrigins,inventoryAdmin=createInventoryAdmin(),notificationService=createNotificationService(database)}){
 const router=Router();
 router.use((req,_res,next)=>/^\/notifications(?:\/|$)/.test(req.path)?next():next('router'));
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(branchesCors(allowedOrigins,{methods:['GET','PATCH'],allowedHeaders:['Accept','Content-Type','Authorization']}));
 router.use((req,res,next)=>req.method==='OPTIONS'?next():inventoryAdmin.require(req,res,next));
 router.use(express.json({limit:'2kb',strict:true}));
 router.get('/notifications',async(req,res)=>res.json(await notificationService.list(notificationFilters(req.query))));
 for(const [route,all]of [['/notifications/read-all',true],['/notifications/:id/read',false]])router.patch(route,async(req,res)=>{
  if(Object.keys(req.query).length)throw new InventoryError(400,'No se admiten parámetros adicionales.');
  notificationReadInput(req.body,all);res.json(await notificationService.read(all?null:id(req.params.id)));
 });
 router.use((error,_req,res,_next)=>{
  if(error instanceof InventoryError)return res.status(error.status).json({error:error.message});
  if(error.status===400||error instanceof SyntaxError)return res.status(400).json({error:'Solicitud no válida.'});
  if(error.type==='entity.too.large')return res.status(413).json({error:'Solicitud demasiado grande.'});
  res.status(503).json({error:'Las notificaciones no están disponibles. Revise la conexión y las migraciones del servidor.'});
 });
 return router;
}