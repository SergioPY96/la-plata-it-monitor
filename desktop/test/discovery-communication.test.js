import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {detectionMessage,initializeDiscovery} from '../../frontend/js/discovery-app.js';
import {InventoryApiError,createInventoryApi} from '../../frontend/js/inventory-api.js';
const scope={branch_number:38,ip_address:'172.168.138.8'},prefix='Sucursal 38 · 172.168.138.8 — ';
for(const [category,responded,expected] of [['no_connection',false,'DVR sin comunicación. Verifique que esté encendido y conectado a la red.'],['timeout',false,'DVR sin comunicación. Verifique que esté encendido y conectado a la red.'],['timeout',true,'Respuesta del DVR demasiado lenta.'],['authentication',true,'Error de autenticación.'],['unsupported',true,'Función no compatible.']])test('concise scoped detection message: '+category+' '+responded,()=>{
 const text=detectionMessage(new InventoryApiError(400,'PRIVATE_INTERNAL',category,{response_received:responded}),scope);assert.ok(text.startsWith(prefix+expected));assert.doesNotMatch(text,/PRIVATE_INTERNAL|está apagado/);
});
test('backend communication and unknown timeout do not assert lack of DVR communication',()=>{
 assert.match(detectionMessage(new InventoryApiError(0,'old'),scope),/servidor central/);assert.doesNotMatch(detectionMessage(new InventoryApiError(408,'old','timeout'),scope),/sin comunicación|demasiado lenta/);
});
test('API retains evidence but never reflects the backend error text in authentication failure',async()=>{
 const api=createInventoryApi({fetchImpl:async()=>Response.json({category:'authentication',error:'PRIVATE_SECRET',diagnostic:{stage:'identity',response_received:true,attempts:[]}},{status:400})});
 await assert.rejects(()=>api('https://central.example','/inventory/detections'),e=>e.diagnostic.response_received===true&&detectionMessage(e,scope).startsWith(prefix+'Error de autenticación.')&&!detectionMessage(e,scope).includes('PRIVATE_SECRET'));
});
test('real DOM: optional incompatible HDD leaves confirmation enabled, technical details collapsed and credentials wiped',async()=>{
 const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8'),dom=new JSDOM(html,{url:'https://client.example'}),find=id=>dom.window.document.getElementById(id);
 const app=initializeDiscovery({document:dom.window.document,confirm:()=>true,request:async()=>({preview_id:'fixture',target:scope,detected:{model:'DS-7104HGHI-F1',manufacturer:'Hikvision',channel_count:4,storage:{state:'unverified',category:'unsupported',disks:[]},attempts:[{path:'/ISAPI/ContentMgmt/Storage',category:'unsupported',http_status:404,duration_ms:10,password:'PRIVATE_SECRET'}]}})});
 try{app.setContext({authorized:true,base:'https://central.example',token:'fixture',branchNumber:38,branches:[{number:38,name:'Sucursal 38'}]});find('device-detect').click();find('detection-ip').value=scope.ip_address;find('detection-user').value='fixture';find('detection-password').value='PRIVATE_SECRET';find('device-detection-form').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
  for(let i=0;i<100&&find('detection-preview').hidden;i++)await new Promise(r=>setTimeout(r,5));
  assert.equal(find('detection-preview').hidden,false);assert.equal(find('detection-confirm').disabled,false);assert.match(find('detection-message').textContent,/Sucursal 38.*172\.168\.138\.8.*HDD: Función no compatible.*Puede confirmar/);assert.equal(find('detection-technical-details').open,false);assert.match(find('detection-technical-details').textContent,/HTTP 404/);assert.doesNotMatch(find('detection-technical-details').textContent,/PRIVATE_SECRET/);assert.equal(find('detection-password').value,'');
 }finally{app.destroy();dom.window.close();}
});
