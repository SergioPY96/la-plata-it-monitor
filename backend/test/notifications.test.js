import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
import {notificationFilters,notificationReadInput} from '../src/notifications/service.js';
test('notificaciones: filtros, fechas UTC, paginación y confirmaciones estrictas',()=>{
 assert.deepEqual(notificationFilters({branch_number:'26',type:'signal',read:'unread',limit:'20',offset:'40',from:'2026-10-30T03:00:00Z',to:'2026-10-31T03:00:00Z'}),{limit:20,offset:40,branch_number:26,type:'signal',read:'unread',from:'2026-10-30T03:00:00.000Z',to:'2026-10-31T03:00:00.000Z'});
 for(const q of [{url:'http://bad'},{branch_number:'66'},{branch_number:['26']},{type:'video'},{read:true},{limit:'101'},{offset:'-1'},{offset:'1e4'},{from:'2026-02-30T00:00:00Z'},{from:'2026-10-30'},{from:'2026-10-30T00:00:00-03:00'},{from:'2026-10-31T00:00:00Z',to:'2026-10-30T00:00:00Z'},{to:'private'}])assert.throws(()=>notificationFilters(q));
 for(const body of [null,[],{},true,{confirm:'READ_NOTIFICATION',read_at:'2026'},{confirm:'READ_ALL_NOTIFICATIONS'}])assert.throws(()=>notificationReadInput(body));
 assert.doesNotThrow(()=>notificationReadInput({confirm:'READ_NOTIFICATION'}));assert.doesNotThrow(()=>notificationReadInput({confirm:'READ_ALL_NOTIFICATIONS'},true));
});
test('API notificaciones: autorización, CORS exacto, validación y errores sin detalles internos',async()=>{
 const token='n'.repeat(43),calls=[];let failure=false;
 const service={list:async input=>{if(failure)throw Error('PRIVATE_CREDENTIAL_IP');calls.push(['list',input]);return {notifications:[],unread_count:0,total:0};},read:async id=>{calls.push(['read',id]);return {marked_count:1};}};
 const server=createApp({allowedOrigins:['http://tauri.localhost'],inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),notificationService:service}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const request=(route='',{method='GET',auth=token,origin='http://tauri.localhost',body,extra={}}={})=>fetch('http://127.0.0.1:'+server.address().port+'/api/notifications'+route,{method,headers:{Origin:origin,...(auth?{Authorization:'Bearer '+auth}:{}),...(body?{'Content-Type':'application/json'}:{}),...extra},body:body?JSON.stringify(body):undefined});
 try{
  for(const [route,options]of [['',{auth:''}],['/1/read',{method:'PATCH',auth:'',body:{confirm:'READ_NOTIFICATION'}}]])assert.equal((await request(route,options)).status,401);
  assert.equal((await request('',{origin:'https://evil.example'})).status,403);assert.equal((await request('',{extra:{'X-Forwarded-Proto':'https'}})).status,403);
  for(const route of ['?limit=101','?enabled=true','?from=secret'])assert.equal((await request(route)).status,400);
  for(const [route,body]of [['/1/read',{}],['/read-all',{confirm:'READ_NOTIFICATION'}],['/0/read',{confirm:'READ_NOTIFICATION'}],['/1/read?read=true',{confirm:'READ_NOTIFICATION'}]])assert.equal((await request(route,{method:'PATCH',body})).status,400);
  assert.equal(calls.length,0);const get=await request();assert.equal(get.status,200);assert.equal(get.headers.get('cache-control'),'no-store');assert.equal((await request('/1/read',{method:'PATCH',body:{confirm:'READ_NOTIFICATION'}})).status,200);assert.equal((await request('/read-all',{method:'PATCH',body:{confirm:'READ_ALL_NOTIFICATIONS'}})).status,200);
  assert.deepEqual(calls.map(c=>c[0]),['list','read','read']);assert.deepEqual(calls.slice(1),[['read','1'],['read',null]]);
  failure=true;const error=await request();assert.equal(error.status,503);assert.doesNotMatch(await error.text(),/PRIVATE/);
  const options=await request('',{method:'OPTIONS',auth:''});assert.equal(options.status,204);assert.equal(options.headers.get('access-control-allow-origin'),'http://tauri.localhost');assert.equal((await request('',{method:'POST'})).status,404);
 }finally{await new Promise(r=>server.close(r));}
});