import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {startAuthUi} from '../../frontend/js/persistent-auth-ui.js';

async function fixture(authenticated=false){
 const dom=new JSDOM(fs.readFileSync(new URL('../../frontend/index.html',import.meta.url),'utf8'));
 const document=dom.window.document,calls=[];let authorized=authenticated,offline=false,tick,changes=0;
 document.addEventListener('persistent-auth-changed',()=>changes++);
 const ui=await startAuthUi({document,setTimer:(fn,ms)=>{assert.equal(ms,30000);tick=fn;},request:async(action,body)=>{
  calls.push({action,body});if(offline)throw Error('offline');
  if(action==='login')authorized=true;if(action==='logout'||action==='recover')authorized=false;
  return {authenticated:authorized};
 }});
 return {dom,document,calls,ui,get changes(){return changes;},offline(value){offline=value;},tick:()=>tick()};
}
test('authentication is inside Administration, outside protected fieldsets, with a single login and recovery',async()=>{
 const f=await fixture();try{const d=f.document,box=d.getElementById('persistent-login');assert.equal(box.closest('#devices-administration-pane')?.id,'devices-administration-pane');assert.equal(box.closest('fieldset'),null);assert.equal(d.querySelectorAll('#persistent-form').length,1);assert.equal(d.querySelectorAll('#persistent-recovery').length,1);assert.equal(d.getElementById('persistent-signin').hidden,false);assert.equal(d.getElementById('persistent-logout').hidden,true);assert.deepEqual(f.calls.map(c=>c.action),['refresh_access']);}finally{f.dom.window.close();}
});
test('DPAPI restoration hides login and recovery; logout restores login and notifies permission consumers',async()=>{
 const f=await fixture(true);try{const d=f.document;assert.equal(d.getElementById('persistent-signin').hidden,true);assert.equal(d.getElementById('persistent-logout').hidden,false);await d.getElementById('persistent-logout').onclick();assert.equal(d.getElementById('persistent-signin').hidden,false);assert.equal(d.getElementById('persistent-logout').hidden,true);assert.equal(f.changes,2);}finally{f.dom.window.close();}
});
test('login clears password, hides recovery, and polling preserves unsubmitted values without extra actions',async()=>{
 const f=await fixture();try{const d=f.document;d.getElementById('persistent-user').value='fixture';d.getElementById('persistent-password').value='fake password';await f.tick();assert.equal(d.getElementById('persistent-password').value,'fake password');d.getElementById('persistent-recovery-details').open=true;await d.getElementById('persistent-form').onsubmit({preventDefault(){}});assert.equal(f.calls.find(c=>c.action==='login').body.password,'fake password');assert.equal(d.getElementById('persistent-password').value,'');assert.equal(d.getElementById('persistent-signin').hidden,true);assert.equal(d.getElementById('persistent-recovery-details').open,false);assert.ok(f.calls.every(c=>['refresh_access','login'].includes(c.action)));}finally{f.dom.window.close();}
});
test('connection failure withdraws administrative UI state and polling can recover without storing password',async()=>{
 const f=await fixture(true);try{f.offline(true);await f.ui.refresh();assert.equal(f.document.getElementById('persistent-signin').hidden,false);assert.match(f.document.getElementById('auth-status').textContent,/bloqueadas/);assert.equal(f.changes,2);f.offline(false);await f.tick();assert.equal(f.document.getElementById('persistent-signin').hidden,true);assert.equal(f.changes,3);}finally{f.dom.window.close();}
});
test('Panel authorization navigates to Administration and focuses login without submitting or running a diagnostic',async()=>{
 const f=await fixture();try{const d=f.document,clicked=[];for(const id of ['devices-tab','devices-administration-tab'])d.getElementById(id).addEventListener('click',e=>{e.preventDefault();clicked.push(id);});d.getElementById('persistent-login').scrollIntoView=()=>{};d.getElementById('dashboard-authorize').click();assert.deepEqual(clicked,['devices-tab','devices-administration-tab']);assert.equal(d.activeElement.id,'persistent-user');assert.deepEqual(f.calls.map(c=>c.action),['refresh_access']);}finally{f.dom.window.close();}
});
