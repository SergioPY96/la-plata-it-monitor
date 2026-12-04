import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {incidentObservations} from '../src/incidents/evaluate.js';
import {incidentFilters,incidentStateInput} from '../src/incidents/service.js';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
const channels=[{id:'3',channel_number:4}],healthy={device:{state:'normal',authenticated:true},storage:{state:'normal',disks:[{state:'normal',free_space:0}]},channels:[{number:4,state:'signal_present',record:null}]};
test('evidencia por componente: señal no implica grabación; HDD lleno no implica falla',()=>{
 assert.deepEqual(incidentObservations(healthy,channels).map(o=>o.evidence),['success','success','success']);
 const faults={...healthy,storage:{state:'error',disks:[{state:'error'}]},channels:[{number:4,state:'no_video'}]};assert.deepEqual(incidentObservations(faults,channels).map(o=>o.evidence),['success','failure','failure']);
 const offline={device:{state:'no_connection',category:'no_connection'},storage:healthy.storage,channels:healthy.channels};assert.deepEqual(incidentObservations(offline,channels).map(o=>o.evidence),['failure','unknown','unknown']);
});
test('autenticación, incompatibilidad, cancelación, respuestas inválidas y desconocidos no son fallas físicas',()=>{
 for(const category of ['authentication','tls','configuration_changed','interrupted'])assert.ok(incidentObservations({...healthy,category},channels).every(o=>o.evidence==='unknown'));
 for(const storage of [{state:'error',disks:[]},{state:'unverified',disks:[]},{state:'error',category:'invalid_response',disks:[{state:'error'}]},{state:'normal',disks:[]}])assert.equal(incidentObservations({...healthy,storage},channels)[1].evidence,'unknown');
 for(const state of ['unverified','no_connection','PAL',undefined])assert.equal(incidentObservations({...healthy,channels:[{number:4,state}]},channels)[2].evidence,'unknown');
 assert.ok(incidentObservations({device:{state:'normal',authenticated:false}},channels).every(o=>o.evidence==='unknown'));
});
test('validaciones estrictas de filtros, paginación y cambio de estado',()=>{
 assert.deepEqual(incidentFilters({branch_number:'26',type:'signal',status:'acknowledged',origin:'automatic'}),{branch_number:26,type:'signal',status:'acknowledged',origin:'automatic',limit:50,offset:0});
 for(const query of [{url:'http://bad'},{branch_number:'66'},{status:'__proto__'},{type:'unknown'},{limit:'101'},{offset:'-1'},{origin:['manual']}])assert.throws(()=>incidentFilters(query));
 for(const body of [{},{confirm:'UPDATE_INCIDENT_STATE',status:'bad'},{confirm:'UPDATE_INCIDENT_STATE',status:'open',origin:'automatic'},{confirm:'UPDATE_INCIDENT_STATE',status:'open',note:'x'.repeat(501)}])assert.throws(()=>incidentStateInput(body));
 assert.deepEqual(incidentStateInput({confirm:'UPDATE_INCIDENT_STATE',status:'acknowledged',note:' Revisado '}),{status:'acknowledged',note:'Revisado'});
});
test('API incidencias exige administrador, HTTPS remoto y CORS exacto; GET no modifica datos',async()=>{
 const token='i'.repeat(43),calls=[],service={list:async q=>{calls.push(['list',q]);return {incidents:[],total:0};},get:async id=>({incident:{id}}),history:async()=>({events:[],total:0}),setState:async(id,input)=>{calls.push(['state',id,input]);return {};}};
 const server=createApp({allowedOrigins:['http://tauri.localhost'],inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),incidentService:service}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const request=(route='',{method='GET',body,auth=token,origin='http://tauri.localhost',extra={}}={})=>fetch('http://127.0.0.1:'+server.address().port+'/api/incidents'+route,{method,headers:{Origin:origin,...(auth?{Authorization:'Bearer '+auth}:{}),...(body?{'Content-Type':'application/json'}:{}),...extra},body:body?JSON.stringify(body):undefined});
 try{
  for(const path of ['','/1','/1/events'])assert.equal((await request(path,{auth:''})).status,401);
  assert.equal((await request('/1/state',{method:'PATCH',body:{status:'resolved'},auth:''})).status,401);
  assert.equal((await request('',{origin:'https://evil.example'})).status,403);assert.equal((await request('',{extra:{'X-Forwarded-Proto':'https'}})).status,403);
  for(const path of ['?ip=203.0.113.1','?limit=1000','/1?token=no','/1/events?status=open','/bad'])assert.equal((await request(path)).status,400);
  assert.deepEqual(calls,[]);assert.equal((await request('?type=signal&status=open')).status,200);assert.equal(calls.length,1);
  assert.equal((await request('/1/state',{method:'PATCH',body:{confirm:'UPDATE_INCIDENT_STATE',status:'acknowledged',note:'Revisión'}})).status,200);assert.equal(calls[1][0],'state');
  const options=await request('',{method:'OPTIONS',auth:''});assert.equal(options.status,204);assert.equal(options.headers.get('access-control-allow-origin'),'http://tauri.localhost');
 }finally{await new Promise(r=>server.close(r));}
});