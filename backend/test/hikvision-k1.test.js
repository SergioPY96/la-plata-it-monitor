import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { legacyChannels,parsePayload } from '../src/adapters/recorders/hikvision/parse.js';
import { runHikvisionDiagnostic } from '../src/adapters/recorders/hikvision/index.js';
import { PATHS } from '../src/adapters/recorders/hikvision/transport.js';
import { DiagnosticError } from '../src/diagnostics/errors.js';
const fixture=await readFile(new URL('./fixtures/hikvision-k1-16-channels.xml',import.meta.url),'utf8');
const expected=Array.from({length:16},(_,i)=>i===7?'no_video':[4,5,10].includes(i)?'unverified':'signal_present');
function transport(modern){const calls=[];return {calls,async get(path){calls.push(path);if(path===PATHS.channels){if(modern instanceof Error)throw modern;return {body:modern,authenticated:true};}return {body:({[PATHS.info]:'<DeviceInfo><model>DS-7116HGHI-K1</model></DeviceInfo>',[PATHS.legacyChannels]:fixture,[PATHS.storage]:'<HDDList><hdd><id>1</id><status>ok</status><freeSpace>0</freeSpace></hdd></HDDList>'})[path],authenticated:true};}};}
test('K1 XML y JSON: 16 canales, 12 con señal, PAL sin verificar y canal 08 sin señal',()=>{
 const parsed=parsePayload(fixture);
 for(const payload of [parsed,parsePayload(JSON.stringify(parsed))]){const channels=legacyChannels(payload);assert.equal(channels.length,16);assert.deepEqual(channels.map(c=>c.state),expected);assert.equal(channels[7].number,8);assert.ok(channels.every(c=>c.record===null));}
});
test('legacy no limita a 4/8/16 canales y conserva pérdida aunque otro resDesc sea desconocido o ausente',()=>{
 for(const count of [4,8,16,32,64]){const channels=legacyChannels({VideoInputChannelList:{VideoInputChannel:Array.from({length:count},(_,i)=>({id:i+1,resDesc:i===1?'NO VIDEO':i===2?undefined:'UNKNOWN'}))}});assert.equal(channels.length,count);assert.equal(channels[1].state,'no_video');assert.ok(channels.filter(c=>c.number!==2).every(c=>c.state==='unverified'));}
 for(const resDesc of ['1280*720(HD720P)P24','1280*720(HD720P)P25-extra','PAL','NTSC'])assert.equal(legacyChannels({VideoInputChannelList:{VideoInputChannel:{id:1,resDesc}}})[0].state,'unverified');
});
test('chanStatus HTTP 200 de estructura desconocida recupera legacy una sola vez y conserva los intentos',async()=>{
 const t=transport('{"UnexpectedStatus":[]}');const result=await runHikvisionDiagnostic({transport:t});assert.equal(result.channels_method,'video_inputs');assert.equal(result.channels_category,undefined);assert.deepEqual(result.channels.map(c=>c.state),expected);assert.equal(result.status,'critical');assert.equal(result.category,'normal');assert.equal(result.storage.state,'normal');assert.equal(result.attempts.find(a=>a.path===PATHS.channels).category,'invalid_response');assert.equal(t.calls.filter(p=>p===PATHS.legacyChannels).length,1);assert.ok(result.attempts.every(a=>a.started_at&&a.finished_at));
});
test('endpoint moderno incompatible también recupera legacy; formato inválido en ambos termina sin bucle',async()=>{
 const t=transport(new DiagnosticError('unsupported','fixture'));assert.equal((await runHikvisionDiagnostic({transport:t})).channels.length,16);
 const bad=transport('{}'),get=bad.get.bind(bad);bad.get=async path=>path===PATHS.legacyChannels?(bad.calls.push(path),{body:'{}',authenticated:true}):get(path);const result=await runHikvisionDiagnostic({transport:bad});assert.equal(result.channels_category,'invalid_response');assert.equal(result.status,'error');assert.equal(bad.calls.filter(p=>p===PATHS.legacyChannels).length,1);
});
test('autenticación, conexión, timeout y TLS no se ocultan con alternativa legacy',async()=>{
 for(const category of ['authentication','no_connection','timeout','tls','device_error']){const t=transport(new DiagnosticError(category,'fixture'));const result=await runHikvisionDiagnostic({transport:t});assert.equal(t.calls.includes(PATHS.legacyChannels),false);assert.equal(result.channels_category,category);assert.equal(result.status,'error');}
});
