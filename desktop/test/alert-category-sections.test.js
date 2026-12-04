import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {initializeSignalWorkspace} from '../../frontend/js/signal-workspace.js';
const html=fs.readFileSync(new URL('../../frontend/index.html',import.meta.url),'utf8');
const rows=['signal','clock','hdd','recording','connection'].map((problem_type,i)=>({id:i+1,device_id:1,device_type:'dvr',branch_number:1,device_name:'Simulado',channel_id:problem_type==='signal'?1:null,channel_number:problem_type==='signal'?1:null,problem_type,status:'open',origin:'automatic',lifecycle_status:'active'}));
function setup(clarity=true){const dom=new JSDOM(html),document=dom.window.document,app=initializeSignalWorkspace({document,presentationClarity:clarity});app.setContext({authorized:true,branches:[{number:1,name:'Simulada'}]});app.render(rows,{known:true,stale:false,entries:new Map()});return {dom,document,app,f:id=>document.getElementById(id),close(){app.destroy();dom.window.close();}};}
test('each Dev category displays only corresponding incident rows and auxiliary sections',()=>{
 const f=setup();try{for(const [category,ids,clock,signal] of [['signal',[1],false,true],['time',[2],true,false],['storage',[3,4],false,false],['offline',[5],false,false],['',[1,2,3,4,5],true,true]]){
  f.app.selectCategory(category);assert.equal(f.f('clock-attention').hidden,!clock,category);assert.equal(f.f('signal-evidence-panel').hidden,!signal,category);assert.equal(f.f('alerts-evidence-filter').hidden,!signal,category);assert.deepEqual([...f.document.querySelectorAll('[data-alert-incident]')].map(n=>Number(n.dataset.alertIncident)).sort(),ids);
 }}finally{f.close();}
});
test('switching category and refreshing preserves clock rows, filters, history and original incidents',()=>{
 const f=setup();try{
  const clock=f.f('clock-attention-list'),row=f.document.createElement('tr');row.innerHTML='<td>Dato horario simulado</td>';clock.replaceChildren(row);const filter=f.f('clock-attention-state');filter.value=filter.options[filter.options.length-1].value;const value=filter.value;f.f('incidents-history-browser').open=true;
  f.app.selectCategory('signal');f.app.render(rows,{known:true,stale:false,entries:new Map()});assert.equal(f.f('clock-attention').hidden,true);assert.equal(clock.firstChild,row);assert.equal(filter.value,value);assert.equal(f.f('incidents-history-browser').open,true);
  f.app.selectCategory('time');assert.equal(f.f('clock-attention').hidden,false);assert.equal(clock.firstChild,row);assert.equal(filter.value,value);assert.ok(rows.every(r=>r.status==='open'));
  f.app.selectCategory('storage');f.f('alerts-reset-filters').click();assert.equal(f.f('alerts-filter-category').value,'');assert.equal(f.f('clock-attention').hidden,false);assert.equal(f.f('signal-evidence-panel').hidden,false);
 }finally{f.close();}
});
test('installed-client default presentation is unchanged by the Dev-only section filtering',()=>{
 const f=setup(false);try{f.app.selectCategory('signal');assert.equal(f.f('clock-attention').hidden,false);f.app.selectCategory('storage');assert.equal(f.f('clock-attention').hidden,false);}finally{f.close();}
});
