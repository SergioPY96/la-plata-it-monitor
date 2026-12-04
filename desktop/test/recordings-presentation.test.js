import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {formatRecordingDate,recordingPresentation} from '../../frontend/js/recordings-presentation.js';

test('horario de Paraguay con formato exacto y segundos, offsets equivalentes y cruce de fecha',()=>{
 assert.equal(formatRecordingDate('2026-10-26T12:12:37Z'),'26/10/2026 09:12:37');
 assert.equal(formatRecordingDate('2026-10-26T09:12:37-03:00'),'26/10/2026 09:12:37');
 assert.equal(formatRecordingDate('2026-10-26T17:42:37+0530'),'26/10/2026 09:12:37');
 assert.equal(formatRecordingDate('2026-10-26T02:12:37Z'),'25/10/2026 23:12:37');
 assert.equal(formatRecordingDate('2026-10-26T03:00:00Z'),'26/10/2026 00:00:00');
});
test('usa reglas históricas IANA, sin restar un offset fijo a los resultados UTC',()=>{
 assert.equal(formatRecordingDate('2024-07-01T12:00:00Z'),'01/07/2024 08:00:00');
 assert.equal(formatRecordingDate('2026-07-01T12:00:00Z'),'01/07/2026 09:00:00');
});
test('fechas ausentes, inválidas y sin zona no dependen del horario local de Windows',()=>{
 for(const value of [undefined,null,'',0,{},'not-a-date','2026-10-26','2026-10-26T12:12:37','2026-99-99T99:99:99Z'])assert.equal(formatRecordingDate(value),'No informado');
});
test('el formato permanece igual en sistemas con distintas zonas locales',()=>{
 const module=new URL('../../frontend/js/recordings-presentation.js',import.meta.url).href;
 for(const TZ of ['UTC','Asia/Tokyo','America/Los_Angeles']){
  const script='import {formatRecordingDate} from '+JSON.stringify(module)+';process.stdout.write(formatRecordingDate("2026-10-26T12:12:37Z"));';
  const result=spawnSync(process.execPath,['--input-type=module','-e',script],{env:{...process.env,TZ},encoding:'utf8'});assert.equal(result.status,0,result.stderr);assert.equal(result.stdout,'26/10/2026 09:12:37');
 }
});
test('última confirmada e historial parcial son dimensiones independientes',()=>{
 const view=recordingPresentation({state:'found',latest_verified:true,search_complete:false},true);assert.equal(view.label,'Última grabación confirmada');assert.equal(view.partialHistory,true);assert.equal(view.unverified,false);
 assert.equal(recordingPresentation({state:'found',latest_verified:true,search_complete:true},true).partialHistory,false);
});
test('ausencia válida, error con evidencia y verificaciones sin finalizar no se confunden',()=>{
 assert.equal(recordingPresentation({state:'not_found',search_complete:true},true).label,'Sin grabaciones encontradas');
 for(const channel of [{state:'unverified',category:'authentication'},{state:'found',latest_verified:false,category:'page_limit'},{state:'not_found',search_complete:false}])assert.equal(recordingPresentation(channel,true).label,channel.state==='unverified'?'Verificación fallida':'Sin verificar');
 assert.equal(recordingPresentation({state:'found',latest_verified:true},false).label,'Sin verificar');
});
test('históricos sin bandera de última no se convierten en última confirmada',()=>{
 const channel=Object.freeze({state:'found',segment_start:'2020-01-01T12:00:00Z'}),view=recordingPresentation(channel,true);assert.equal(view.label,'Grabación encontrada');assert.equal(view.confirmed,false);assert.deepEqual(channel,{state:'found',segment_start:'2020-01-01T12:00:00Z'});
});