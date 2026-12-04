import express, { Router } from 'express';
import { branchesCors } from '../middleware/branches-cors.js';
import { createInventoryAdmin } from '../inventory/admin.js';
import { createInventoryService } from '../inventory/service.js';
import {createDvrInventory,dvrInventoryFilters} from '../inventory/dvr-overview.js';
import { InventoryError, deviceInput, channelInput, listInput, id } from '../inventory/validation.js';
export function createInventoryRouter({database,allowedOrigins,inventoryService,inventoryAdmin,dvrInventoryService,runtime}={}) {
  const router=Router(), service=inventoryService||createInventoryService(database), admin=inventoryAdmin||createInventoryAdmin();
  const dvrInventory=dvrInventoryService||createDvrInventory(database,{runtime});
  router.use((req,_res,next)=>/^\/(?:devices(?:\/|$)|inventory\/(?:access|pilots|branches|dvr-overview)\/?$)/.test(req.path)?next():next('router'));
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.use(branchesCors(allowedOrigins,{methods:['GET','POST','PATCH'],allowedHeaders:['Accept','Content-Type','Authorization']}));
  router.use((req,res,next)=>['GET','HEAD','OPTIONS'].includes(req.method)?next():admin.require(req,res,next));
  router.use(express.json({limit:'16kb',strict:true}));
  router.get('/inventory/access',async(req,res)=>res.json(await admin.access(req)));
  router.get('/inventory/dvr-overview',admin.require,async(req,res)=>res.json(await dvrInventory.report(dvrInventoryFilters(req.query))));
  router.get('/devices',async(req,res)=>res.json(await service.list(listInput(req.query))));
  router.post('/devices',async(req,res)=>res.status(201).json({device:await service.create(deviceInput(req.body))}));
  router.get('/devices/:id',async(req,res)=>res.json({device:await service.get(id(req.params.id))}));
  router.patch('/devices/:id',async(req,res)=>res.json({device:await service.update(id(req.params.id),deviceInput(req.body,true))}));
  router.get('/devices/:id/channels',async(req,res)=>res.json({channels:await service.channels(id(req.params.id))}));
  router.post('/devices/:id/channels',async(req,res)=>res.status(201).json({channel:await service.saveChannel(id(req.params.id),channelInput(req.body))}));
  router.patch('/devices/:id/channels/:channelId',async(req,res)=>res.json({channel:await service.saveChannel(id(req.params.id),channelInput(req.body,true),id(req.params.channelId))}));
  router.post('/inventory/branches',async(req,res)=>{
    if(!req.body||Object.keys(req.body).length!==1||req.body.confirm!=='REGISTER_BRANCHES_01_65')throw new InventoryError(400,'Confirme el registro de las sucursales 01–65.');
    res.json(await service.registerBranches());
  });
  router.post('/inventory/pilots',async(req,res)=>{
    if(Object.keys(req.body||{}).length!==1||req.body.confirm!=='REGISTER_PILOTS')throw new InventoryError(400,'Confirme explícitamente el registro piloto.');
    res.json(await service.seedPilots());
  });
  router.use((error,_req,res,_next)=>{
    if(error instanceof InventoryError)return res.status(error.status).json({error:error.message});
    if(error.type==='entity.too.large')return res.status(413).json({error:'Formulario demasiado grande.'});
    if(error instanceof SyntaxError)return res.status(400).json({error:'JSON no válido.'});
    if(error.code==='23505')return res.status(409).json({error:'Ya existe ese dispositivo, canal o asociación.'});
    if(error.code==='23503')return res.status(409).json({error:'La asociación no es válida o existen canales vinculados. Desvincule primero.'});
    if(error.code==='23514')return res.status(400).json({error:'Los datos no respetan la capacidad o las reglas del inventario.'});
    res.status(503).json({error:'El inventario no está disponible. Verifique la configuración y las migraciones del servidor.'});
  });
  return router;
}
