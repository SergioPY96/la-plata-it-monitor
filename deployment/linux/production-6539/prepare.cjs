const fs=require('fs'),p=require('path'),stage='deployment/linux/production-6539';const names=['frontend/js/clock-presentation.js','frontend/index.html','desktop/test/clock.test.js','backend/scripts/verify-client-provenance.cjs'];for(const file of names){const out=p.join(stage,'baseline',file);fs.mkdirSync(p.dirname(out),{recursive:true});fs.copyFileSync(file,out);}
let f=names[0],s=fs.readFileSync(f,'utf8');const start=s.indexOf('export function clockDifference'),end=s.indexOf('\nconst reasons=',start);
s=s.slice(0,start)+`export function clockDifference(value){
 if(typeof value!=='number'||!Number.isFinite(value))return 'No verificable';
 if(value===0)return '0 h 00 min';
 const absolute=Math.abs(value),direction=value>0?'adelantado':'atrasado';
 if(absolute<60)return 'Menos de 1 min \u00b7 '+direction;
 const minutes=Math.round(absolute/60),hours=Math.floor(minutes/60),remainder=minutes%60;
 const approximate=Math.abs(absolute-minutes*60)>0.000001;
 return (approximate?'\u2248 ':'')+hours+' h '+String(remainder).padStart(2,'0')+' min \u00b7 '+direction;
}
`+s.slice(end);
const old="const detected=cell(formatRecordingDate(r.dvr_time));if(r.dvr_reported_time){const raw=document.createElement('small');raw.textContent='Reportada: '+r.dvr_reported_time+(r.time_zone?' \u00b7 '+r.time_zone:'');detected.append(raw);}cell(clockDifference(r.difference_seconds));";
const next="const detected=cell('DVR: '+formatRecordingDate(r.dvr_time));const reference=document.createElement('small');reference.textContent='Referencia: '+formatRecordingDate(r.server_time)+' \u00b7 Paraguay';detected.append(reference);if(r.dvr_reported_time){const details=document.createElement('details'),summary=document.createElement('summary'),raw=document.createElement('small');summary.textContent='Hora original y zona';raw.textContent='Reportada: '+r.dvr_reported_time+(r.time_zone?' \u00b7 '+r.time_zone:'');details.append(summary,raw);detected.append(details);}cell(clockDifference(r.difference_seconds));";
if(!s.includes(old))throw Error('Expected clock presentation changed');s=s.replace(old,next);fs.writeFileSync(f,s);
f=names[1];s=fs.readFileSync(f,'utf8').replace('<th>Hora detectada \u00b7 Paraguay</th>','<th>Hora DVR / referencia \u00b7 Paraguay</th>').replace('No se modifica ning\u00fan DVR.</p><p id="clock-reference-status"','Los desfases se muestran en horas y minutos; \u2248 indica redondeo. El umbral se eval\u00faa con la precisi\u00f3n original. No se modifica ning\u00fan DVR.</p><p id="clock-reference-status"');fs.writeFileSync(f,s);
f=names[2];s=fs.readFileSync(f,'utf8');s=s.replace("dvr_time:'2026-11-09T20:01:30Z',dvr_reported_time:'2026-11-09T17:01:30-03:00'", "dvr_time:'2026-11-09T21:30:00Z',dvr_reported_time:'2026-11-09T17:00:00-04:30',server_time:'2026-11-09T20:00:00Z'").replace("time_zone:'CST+3:00:00'","time_zone:'CST+4:30:00'").replace('/Reportada: 2026-11-09T17:01:30-03:00/','/Reportada: 2026-11-09T17:00:00-04:30/');
const a=s.indexOf("test('positive and negative differences"),b=s.indexOf("test('new critical reasons",a);s=s.slice(0,a)+`test('human clock differences preserve direction and make rounding explicit without seconds',()=>{
 for(const [value,expected]of [[5400,'1 h 30 min \u00b7 adelantado'],[-39600,'11 h 00 min \u00b7 atrasado'],[-39601.468,'\u2248 11 h 00 min \u00b7 atrasado'],[5398.572,'\u2248 1 h 30 min \u00b7 adelantado'],[3600,'1 h 00 min \u00b7 adelantado'],[3600.001,'\u2248 1 h 00 min \u00b7 adelantado'],[0,'0 h 00 min'],[1,'Menos de 1 min \u00b7 adelantado'],[-45,'Menos de 1 min \u00b7 atrasado'],[86400,'24 h 00 min \u00b7 adelantado']])assert.equal(clockDifference(value),expected);
 for(const value of [null,undefined,NaN,Infinity,'5400'])assert.equal(clockDifference(value),'No verificable');
});
`+s.slice(b);
s+=`
test('clock table shows DVR and actual midpoint reference in Paraguay while keeping original timezone in optional details',()=>{const dom=new JSDOM(html);try{updateClockViews(dom.window.document,[row]);const tr=dom.window.document.querySelector('[data-clock-device="11"]'),cells=tr.querySelectorAll('td');assert.match(cells[2].textContent,/DVR: 09\\/11\\/2026 18:30:00/);assert.match(cells[2].textContent,/Referencia: 09\\/11\\/2026 17:00:00.*Paraguay/);assert.equal(cells[2].querySelector('details').open,false);assert.match(cells[3].textContent,/1 h 30 min/);}finally{dom.window.close();}});
`;
fs.writeFileSync(f,s);console.log('Presentation updated, backend calculations unchanged.');
