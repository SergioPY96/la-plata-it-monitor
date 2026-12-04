import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {initializeWorkspace} from '../../frontend/js/workspace-layout.js';
import {startAuthUi} from '../../frontend/js/persistent-auth-ui.js';
async function setup(){
 const dom=new JSDOM(fs.readFileSync(new URL('../../frontend/index.html',import.meta.url),'utf8'));
 const document=dom.window.document;await startAuthUi({document,request:async()=>({authenticated:false}),setTimer(){}});
 return {dom,document,close:()=>dom.window.close()};
}
test('development sidebar moves existing navigation and administration controls without cloning forms or changing permissions',async()=>{
 const f=await setup();try{
  const d=f.document,form=d.getElementById('device-detection-form'),editor=d.getElementById('device-form'),detect=d.getElementById('device-detect'),nav=d.getElementById('devices-tab'),formCount=d.forms.length;
  detect.disabled=true;let clicks=0;nav.addEventListener('click',e=>{e.preventDefault();clicks++;});
  initializeWorkspace({document:d});
  assert.equal(d.querySelector('#workspace-sidebar #devices-tab'),nav);nav.click();assert.equal(clicks,1);
  assert.equal(d.querySelector('#workspace-detection form'),form);assert.equal(d.querySelector('#workspace-registration #device-form'),editor);
  assert.equal(d.querySelector('#workspace-quick #device-detect'),detect);assert.equal(detect.disabled,true);
  assert.equal(form.hidden,true);assert.equal(editor.hidden,true);assert.equal(d.forms.length,formCount);
  assert.equal(d.getElementById('persistent-login').closest('fieldset'),null);
  initializeWorkspace({document:d});assert.equal(d.querySelectorAll('#workspace-sidebar').length,1);
 }finally{f.close();}
});
test('session header reflects validated UI state and opens administration without authenticating or executing diagnostics',async()=>{
 const f=await setup();try{
  const d=f.document;initializeWorkspace({document:d});const clicked=[];
  for(const id of ['devices-tab','devices-administration-tab'])d.getElementById(id).addEventListener('click',e=>{e.preventDefault();clicked.push(id);});
  d.getElementById('workspace-session').click();assert.deepEqual(clicked,['devices-tab','devices-administration-tab']);assert.equal(d.activeElement.id,'persistent-user');assert.match(d.getElementById('workspace-session').textContent,/Solo consulta/);
  d.getElementById('persistent-login').dataset.authenticated='true';d.dispatchEvent(new f.dom.window.Event('persistent-auth-changed'));
  assert.match(d.getElementById('workspace-session').textContent,/Sesión verificada/);assert.equal(d.getElementById('persistent-title').textContent,'Sesión administrativa activa');
 }finally{f.close();}
});
test('configuration shortcuts open only existing settings and preserve disabled protected controls',async()=>{
 const f=await setup();try{
  const d=f.document;initializeWorkspace({document:d});const original=d.getElementById('global-interval-panel'),details=original.closest('details');
  d.getElementById('workspace-config-shortcut').click();assert.equal(details.open,true);assert.equal(d.getElementById('global-interval-apply').disabled,true);assert.equal(d.getElementById('global-interval-panel'),original);
  d.getElementById('workspace-settings').click();assert.equal(d.getElementById('workspace-settings-screen').hidden,false);assert.equal(d.getElementById('backend-url').readOnly,true);assert.equal(d.querySelector('.header-tools #server-settings'),null);
  const ids=[...d.querySelectorAll('[id]')].map(n=>n.id);assert.equal(new Set(ids).size,ids.length);
 }finally{f.close();}
});
