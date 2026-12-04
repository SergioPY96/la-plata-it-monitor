import {Router} from 'express';
import {createInventoryAdmin} from '../inventory/admin.js';
import {InventoryError} from '../inventory/validation.js';
import {branchesCors} from '../middleware/branches-cors.js';
import {createDashboardService,dashboardFilters} from '../dashboard/service.js';
export function createDashboardRouter({database,allowedOrigins,inventoryAdmin=createInventoryAdmin(),dashboardService,runtime}) {
  const router=Router(),service=dashboardService||createDashboardService(database,{runtime});
  router.use((req,_res,next)=>/^\/dashboard(?:\/|$)/.test(req.path)?next():next('router'));
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.use(branchesCors(allowedOrigins,{methods:['GET'],allowedHeaders:['Accept','Authorization']}));
  router.use((req,res,next)=>req.method==='OPTIONS'?next():inventoryAdmin.require(req,res,next));
  router.get('/dashboard',async(req,res)=>res.json(await service.report(dashboardFilters(req.query))));
  router.get('/dashboard/branches/:number/devices',async(req,res)=>{
    if(!/^[1-9][0-9]?$/.test(req.params.number)||Number(req.params.number)>65||Object.keys(req.query).some(k=>!['limit','offset'].includes(k)))throw new InventoryError(400,'Sucursal o paginación no válida.');
    res.json(await service.devices(Number(req.params.number),dashboardFilters(req.query)));
  });
  router.use((error,_req,res,_next)=>{
    if(error instanceof InventoryError)return res.status(error.status).json({error:error.message});
    res.status(503).json({error:'El panel no está disponible. Revise la conexión y las migraciones del servidor.',category:'database_unavailable'});
  });
  return router;
}