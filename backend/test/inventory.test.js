import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createInventoryAdmin } from '../src/inventory/admin.js';
import { deviceInput, channelInput, listInput, id } from '../src/inventory/validation.js';
const token='a'.repeat(43),tokenHash=createHash('sha256').update(token).digest('hex');
const valid={branch_number:35,name:'DVR',device_type:'dvr',ip_address:'172.168.135.8',channel_capacity:16};
async function withApi(callback,{admin=createInventoryAdmin({tokenHash,production:false}),service={}}={}) {
  let calls=0;
  const fake={list:async()=>{calls++;return {devices:[],total:0,limit:100,offset:0};},create:async value=>{calls++;return {...value,id:'1'};},...service};
  const server=createApp({allowedOrigins:['http://tauri.localhost'],inventoryService:fake,inventoryAdmin:admin}).listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try{await callback(`http://127.0.0.1:${server.address().port}`,()=>calls);}finally{await new Promise(resolve=>server.close(resolve));}
}
const post=(base,body,secret=token,headers={})=>fetch(base+'/api/devices',{method:'POST',headers:{'Content-Type':'application/json',...(secret?{Authorization:'Bearer '+secret}:{}),...headers},body:JSON.stringify(body)});

test('inventario valida tipos, IPv4/IPv6, capacidad variable y datos desconocidos',()=>{
  assert.equal(deviceInput(valid).channel_capacity,16);
  assert.equal(deviceInput({...valid,ip_address:'2001:db8::1',port:null,protocol:null}).port,null);
  assert.deepEqual(deviceInput({model:null},true),{model:null});
  assert.deepEqual(channelInput({channel_number:16,name:null,camera_device_id:'9'}),{channel_number:16,name:null,camera_device_id:'9'});
});
test('rechaza campos sensibles, habilitacion, estados inventados y entradas invalidas',()=>{
  for(const extra of [{password:'secret'},{credentials:{}},{enabled:true},{status:'online'},{last_checked_at:'2026-01-01'},{adapter_key:'isapi'}])assert.throws(()=>deviceInput({...valid,...extra}));
  for(const input of [{...valid,ip_address:'bad'},{...valid,port:0},{...valid,port:1.5},{...valid,protocol:'ISAPI'},{...valid,channel_capacity:0},{...valid,device_type:'camera'},{}])assert.throws(()=>deviceInput(input));
  assert.throws(()=>channelInput({channel_number:1,status:'online'}));
  assert.throws(()=>channelInput({channel_number:1,video_state:'normal'}));
  assert.throws(()=>channelInput({channel_number:0}));
  assert.throws(()=>id(9007199254740992));assert.throws(()=>id('1 OR 1=1'));
  assert.throws(()=>listInput({branch_number:'35 OR 1=1'}));assert.throws(()=>listInput({password:'x'}));
});
test('API permite lectura y no expone configuracion administrativa',async()=>{
  await withApi(async base=>{
    const result=await fetch(base+'/api/devices');assert.equal(result.status,200);assert.deepEqual((await result.json()).devices,[]);
    const access=await (await fetch(base+'/api/inventory/access')).json();assert.deepEqual(access,{write_enabled:true,authenticated:false});
    assert.equal(JSON.stringify(access).includes(tokenHash),false);
  });
});
test('escrituras sin autorizacion o con clave incorrecta no llegan al servicio',async()=>{
  await withApi(async(base,calls)=>{
    for(const secret of ['', 'b'.repeat(43),'short'])assert.equal((await post(base,valid,secret)).status,401);
    assert.equal(calls(),0);
    const response=await post(base,valid);assert.equal(response.status,201);assert.equal(calls(),1);
  });
});
test('edicion cerrada por defecto y HTTP rechazado en modo produccion',async()=>{
  for(const [admin,expected]of [[createInventoryAdmin({tokenHash:null}),503],[createInventoryAdmin({tokenHash,production:true}),403]]){
    await withApi(async(base,calls)=>{assert.equal((await post(base,valid)).status,expected);assert.equal(calls(),0);},{admin});
  }
});
test('HTTP con cabeceras de proxy no se confunde con administracion local directa',async()=>{
  await withApi(async(base,calls)=>{assert.equal((await post(base,valid,token,{'X-Forwarded-For':'203.0.113.1','X-Forwarded-Proto':'https'})).status,403);assert.equal(calls(),0);});
});
test('CORS administrativo exige origen exacto y permite preflight de PATCH con Authorization',async()=>{
  await withApi(async(base,calls)=>{
    assert.equal((await post(base,valid,token,{Origin:'https://evil.example'})).status,403);assert.equal(calls(),0);
    const response=await fetch(base+'/api/devices/1',{method:'OPTIONS',headers:{Origin:'http://tauri.localhost','Access-Control-Request-Method':'PATCH','Access-Control-Request-Headers':'authorization,content-type'}});
    assert.equal(response.status,204);assert.equal(response.headers.get('access-control-allow-origin'),'http://tauri.localhost');assert.match(response.headers.get('access-control-allow-methods'),/PATCH/);assert.match(response.headers.get('access-control-allow-headers'),/Authorization/);
  });
});
test('JSON invalido y campos prohibidos producen errores seguros sin invocar escrituras',async()=>{
  await withApi(async(base,calls)=>{
    assert.equal((await post(base,{...valid,password:'private-secret'})).status,400);
    const response=await fetch(base+'/api/devices',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{invalid'});
    assert.equal(response.status,400);assert.deepEqual(await response.json(),{error:'JSON no válido.'});assert.equal(calls(),0);
  });
});
test('errores PostgreSQL nunca exponen SQL, claves ni rutas internas',async()=>{
  await withApi(async base=>{
    const response=await fetch(base+'/api/devices');assert.equal(response.status,503);
    assert.doesNotMatch(await response.text(),/private-secret|SELECT|internal/);
  },{service:{list:async()=>{throw new Error('SELECT private-secret internal');}}});
});
