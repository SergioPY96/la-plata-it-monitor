import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyChannels,modernChannels,parsePayload } from '../src/adapters/recorders/hikvision/parse.js';
import { runHikvisionDiagnostic } from '../src/adapters/recorders/hikvision/index.js';
import { PATHS } from '../src/adapters/recorders/hikvision/transport.js';
import { DiagnosticError } from '../src/diagnostics/errors.js';
const wrap=channels=>'<VideoInputChannelList xmlns="http://www.hikvision.com/ver20/XMLSchema">'+channels.map(([id,res])=>'<VideoInputChannel><id>'+id+'</id>'+(res===undefined?'':'<resDesc>'+res+'</resDesc>')+'</VideoInputChannel>').join('')+'</VideoInputChannelList>';

test('F1 reconoce exclusivamente HD720P25/HD720P30 confirmados y NO VIDEO',()=>{
 const result=legacyChannels(parsePayload(wrap([[1,'HD720P25'],[2,'HD720P30'],[3,' hd720p25 '],[4,'NO VIDEO']])));
 assert.deepEqual(result.map(c=>c.state),['signal_present','signal_present','signal_present','no_video']);assert.ok(result.every(c=>c.record===null&&c.online===null));
});
test('campos desconocidos, ausentes, vacíos y resoluciones no validadas no prueban señal',()=>{
 for(const resDesc of [undefined,null,'',' ','UNKNOWN','HD9999P30','HD720P25-extra','1920x1080','HD1080P25',12,{},['HD720P25']]){
  const channel=legacyChannels({VideoInputChannelList:{VideoInputChannel:{id:1,resDesc,record:1,enabled:true,eventState:'inactive'}}})[0];assert.equal(channel.state,'unverified');assert.equal(channel.record,null);
 }
 assert.deepEqual(legacyChannels(parsePayload(wrap([]))),[]);
 assert.equal(legacyChannels(parsePayload(wrap([[1,undefined]])))[0].state,'unverified');
});
test('señal legacy no implica grabación aunque el payload contenga un record ajeno a este contrato',()=>{
 for(const resDesc of ['HD720P25','HD720P30','NO VIDEO']){
  const channel=legacyChannels({VideoInputChannelList:{VideoInputChannel:{id:1,resDesc,record:1,recordStatus:0}}})[0];assert.equal(channel.record,null);
 }
});
test('chanStatus moderno mantiene estados y grabación independientes',()=>{
 const channels=modernChannels({ChanStatus:[{chanNo:1,online:1,record:0,signal:0},{chanNo:2,online:1,record:1,signal:0},{chanNo:3,online:1,record:1,signal:1},{chanNo:4,online:0,record:0,signal:0}]});
 assert.deepEqual(channels.map(c=>c.state),['normal','normal','no_video','no_connection']);assert.deepEqual(channels.map(c=>c.record),[0,1,1,0]);
});
test('diagnóstico F1 conserva fechas, canal 04 y recuperación HDD de etapa 5.1',async()=>{
 const calls=[];const transport={async get(path){calls.push(path);if(path===PATHS.channels)throw new DiagnosticError('unsupported','legacy');const payloads={
  [PATHS.info]:'<DeviceInfo><model>DS-7104HGHI-F1</model></DeviceInfo>',
  [PATHS.legacyChannels]:wrap([[1,'HD720P25'],[2,'HD720P30'],[3,'HD720P25'],[4,'NO VIDEO']]),
  [PATHS.storage]:'<unsupported-format/>',
  [PATHS.storageHdd]:'<HDDList><hdd><id>1</id><status>ok</status><freeSpace>0</freeSpace></hdd></HDDList>'
 };return {body:payloads[path],authenticated:true};}};
 const result=await runHikvisionDiagnostic({transport});assert.deepEqual(result.channels.map(c=>c.state),['signal_present','signal_present','signal_present','no_video']);assert.ok(result.channels.every(c=>c.record===null));assert.equal(result.storage.state,'normal');assert.equal(result.status,'critical');assert.ok(result.attempts.every(a=>a.started_at&&a.finished_at&&a.duration_ms>=0));assert.equal(calls.includes(PATHS.hdd),false);
});
