import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {initializeConnectionSettings} from '../../frontend/js/connection-settings-screen.js';
import {initializeApp} from '../../frontend/js/desktop-app.js';
import {BACKEND_URL_KEY} from '../../frontend/js/backend-config.js';

function setup(){
 const dom=new JSDOM(fs.readFileSync(new URL('../../frontend/index.html',import.meta.url),'utf8'));
 const document=dom.window.document,button=document.createElement('button');document.body.append(button);
 const options={document,button,nav:document.querySelector('.module-nav'),main:document.querySelector('main')};
 return {dom,document,button,options,find:id=>document.getElementById(id)};
}
const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
test('settings relocates the original form once, removes topbar summary and floating class, and preserves restrictions and values',()=>{
 const f=setup();let ui;try{
  const form=f.find('server-form'),url=f.find('backend-url'),submit=form.querySelector('button[type=submit]');url.value='https://fixture.invalid:9443';url.readOnly=true;submit.disabled=true;f.find('clear-url').disabled=true;
  ui=initializeConnectionSettings(f.options);f.button.click();
  assert.equal(f.find('workspace-settings-screen').hidden,false);assert.equal(f.find('server-form'),form);assert.equal(form.closest('#workspace-settings-screen')?.id,'workspace-settings-screen');
  assert.equal(f.document.querySelector('.header-tools #server-settings'),null);assert.equal(f.document.querySelector('#server-settings > summary'),null);assert.equal(form.classList.contains('connection-popover'),false);
  assert.equal(url.value,'https://fixture.invalid:9443');assert.equal(url.readOnly,true);assert.equal(submit.disabled,true);assert.equal(f.find('clear-url').disabled,true);assert.ok(f.find('workspace-connection-restriction'));
  assert.equal(f.document.querySelectorAll('#server-form').length,1);
 }finally{ui?.destroy();f.dom.window.close();}
});
test('connection state mirrors real connection state including errors without issuing another check',async()=>{
 const f=setup(),ui=initializeConnectionSettings(f.options);try{
  const source=f.find('server-status'),target=f.find('workspace-connection-status');
  for(const [state,text] of [['loading','Conectando'],['connected','Conectado'],['error','Sin conexión'],['unconfigured','Pendiente de configurar']]){source.dataset.state=state;source.textContent=text;await settle();assert.equal(target.dataset.state,state);assert.equal(target.textContent,text);}
 }finally{ui.destroy();f.dom.window.close();}
});
test('moved form retains original URL validation, storage, connect and clear handlers with isolated stub services',async()=>{
 const f=setup(),values=new Map(),calls=[];let app,ui;try{
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  app=initializeApp({document:f.document,storage,policy:{},fetchHealth:async url=>calls.push(['health',url]),fetchBranches:async url=>{calls.push(['branches',url]);return [];}});await app.ready;
  ui=initializeConnectionSettings(f.options);f.button.click();const url=f.find('backend-url');url.value='https://fixture.invalid:9443/';
  f.find('server-form').dispatchEvent(new f.dom.window.Event('submit',{bubbles:true,cancelable:true}));await settle();
  assert.equal(values.get(BACKEND_URL_KEY),'https://fixture.invalid:9443');assert.deepEqual(calls,[['health','https://fixture.invalid:9443'],['branches','https://fixture.invalid:9443']]);assert.equal(f.find('workspace-connection-status').dataset.state,'connected');
  for(const invalid of ['http://remote.invalid','https://user:secret@fixture.invalid','https://fixture.invalid?token=secret']){url.value=invalid;f.find('server-form').dispatchEvent(new f.dom.window.Event('submit',{cancelable:true}));assert.equal(f.find('config-message').dataset.error,'true');assert.equal(values.get(BACKEND_URL_KEY),'https://fixture.invalid:9443');}
  assert.equal(calls.length,2);f.find('clear-url').click();await settle();assert.equal(values.has(BACKEND_URL_KEY),false);assert.equal(url.value,'');assert.equal(f.find('workspace-connection-status').dataset.state,'unconfigured');assert.equal(calls.length,2);
 }finally{ui?.destroy();app?.destroy();f.dom.window.close();}
});
test('leaving settings preserves form drafts and module selection, without submitting or modifying authentication',()=>{
 const f=setup(),ui=initializeConnectionSettings(f.options);try{
  let submitted=0;f.find('server-form').addEventListener('submit',()=>submitted++);f.find('backend-url').value='https://draft.invalid';f.find('devices-selected').dataset.testSelection='kept';f.button.click();assert.equal(f.button.getAttribute('aria-current'),'page');
  f.find('devices-tab').addEventListener('click',e=>e.preventDefault());f.find('devices-tab').click();assert.equal(f.find('workspace-settings-screen').hidden,true);assert.equal(f.button.hasAttribute('aria-current'),false);
  f.button.click();assert.equal(f.find('backend-url').value,'https://draft.invalid');assert.equal(f.find('devices-selected').dataset.testSelection,'kept');assert.equal(submitted,0);
 }finally{ui.destroy();f.dom.window.close();}
});
test('an existing connection configuration error opens the full settings screen on initialization',()=>{
 const f=setup();let ui;try{f.find('server-settings').open=true;f.find('config-message').textContent='Dirección no válida';ui=initializeConnectionSettings(f.options);assert.equal(f.find('workspace-settings-screen').hidden,false);assert.equal(f.find('config-message').textContent,'Dirección no válida');}finally{ui?.destroy();f.dom.window.close();}
});
