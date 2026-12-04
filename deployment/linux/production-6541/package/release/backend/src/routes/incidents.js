import express,{Router} from 'express';
import { createIncidentService,incidentFilters,incidentStateInput } from '../incidents/service.js';
import { createInventoryAdmin } from '../inventory/admin.js';
import { InventoryError,id } from '../inventory/validation.js';
import { branchesCors } from '../middleware/branches-cors.js';
export function createIncidentsRouter({database,allowedOrigins,inventoryAdmin=createInventoryAdmin(),incidentService=createIncidentService(database)}) {
  const router=Router();
  router.use((req,_res,next)=>/^\/incidents(?:\/|$)/.test(req.path)?next():next('router'));
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.use(branchesCors(allowedOrigins,{methods:['GET','PATCH'],allowedHeaders:['Accept','Content-Type','Authorization']}));
  router.use((req,res,next)=>req.method==='OPTIONS'?next():inventoryAdmin.require(req,res,next));
  router.use(express.json({limit:'4kb',strict:true}));
  router.get('/incidents',async(req,res)=>res.json(await incidentService.list(incidentFilters(req.query))));
  router.get('/incidents/overview',async(req,res)=>{if(Object.keys(req.query).length)throw new InventoryError(400,'No se admiten par?metros adicionales.');res.json(await incidentService.overview());});
  router.get('/incidents/:id',async(req,res)=>{if(Object.keys(req.query).length)throw new InventoryError(400,'No se admiten parámetros adicionales.');res.json(await incidentService.get(id(req.params.id)));});
  router.get('/incidents/:id/events',async(req,res)=>{
    if(Object.keys(req.query).some(k=>!['limit','offset'].includes(k)))throw new InventoryError(400,'Paginación no válida.');
    res.json(await incidentService.history(id(req.params.id),incidentFilters(req.query)));
  });
  router.patch('/incidents/:id/state',async(req,res)=>{if(Object.keys(req.query).length)throw new InventoryError(400,'No se admiten parámetros adicionales.');res.json(await incidentService.setState(id(req.params.id),incidentStateInput(req.body)));});
  router.use((error,_req,res,_next)=>{
    if(error instanceof InventoryError)return res.status(error.status).json({error:error.message});
    if(error.status===400||error instanceof SyntaxError)return res.status(400).json({error:'Solicitud no válida.'});
    if(error.type==='entity.too.large')return res.status(413).json({error:'Solicitud demasiado grande.'});
    res.status(503).json({error:'Las incidencias no están disponibles. Revise las migraciones y la configuración del servidor.'});
  });
  return router;
}