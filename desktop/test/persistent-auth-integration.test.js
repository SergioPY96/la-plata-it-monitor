import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {getRuntimePolicy} from '../../frontend/js/runtime-policy.js';
import {createNativeAdmin} from '../../frontend/js/admin-native.js';
import {labFetch} from '../../frontend/js/persistent-auth-bridge.js';
import {JSDOM} from 'jsdom';
test('persistent auth mode needs both immutable native flags; production and independent Dev remain distinct',()=>{
 for(const value of [false,true]){const scope={__LA_PLATA_AUTH_LAB__:true};Object.defineProperty(scope,'__LA_PLATA_DEV__',{value,writable:false,configurable:false});assert.equal(getRuntimePolicy(scope).authenticationLab,false);Object.defineProperty(scope,'__LA_PLATA_AUTH_LAB__',{value:true,writable:false,configurable:false});assert.equal(getRuntimePolicy(scope).authenticationLab,!value);}
 assert.equal(getRuntimePolicy({location:{search:'?authenticationLab=true'}}).authenticationLab,false);
});
test('reader Dev never invokes legacy or persistent administration; laboratory adapter returns only an opaque handle',async()=>{
 let calls=[];const invoke=async(command,body)=>{calls.push([command,body]);return {authenticated:true};};const reader=createNativeAdmin({invoke,policy:{development:true}});assert.equal(reader.available,false);await assert.rejects(reader.restore('https://server.invalid'));assert.deepEqual(calls,[]);
 const lab=createNativeAdmin({invoke,policy:{authenticationLab:true,development:false}}),session=await lab.restore('https://127.0.0.1:9443');assert.match(session.session_token,/^lpsession_[A-Za-z0-9_-]{43}$/);assert.equal(calls[0][0],'auth_lab');assert.equal(JSON.stringify(session).includes('lprefresh_'),false);
});
test('usual Dev launcher has isolated identity and explicit features; the old reader command is retained',()=>{
 const pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url)));assert.equal(pkg.scripts.dev,'node scripts/dev-auth.cjs');assert.equal(pkg.scripts['dev:reader'],'node scripts/dev-readonly.cjs');
 const config=JSON.parse(fs.readFileSync(new URL('../src-tauri/tauri.auth-dev.json',import.meta.url)));assert.equal(config.identifier,'com.laplata.itmonitor.authdev');assert.equal(config.bundle.active,false);assert.equal(config.app.security.devCsp.includes('connect-src https:'),false);
 const source=fs.readFileSync(new URL('../src-tauri/src/persistent_lab.rs',import.meta.url),'utf8');assert.match(source,/!tauri::is_dev\(\)\|\|!cfg!\(debug_assertions\)/);assert.match(source,/allowed_context/);
});
test('canceling critical reauthentication makes no native/server request and is not a connection failure',async()=>{
 const dom=new JSDOM('<body></body>'),prior=globalThis.document;globalThis.document=dom.window.document;
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.returnValue='cancel';this.dispatchEvent(new dom.window.Event('close'));};
 try{const response=await labFetch('https://127.0.0.1:9443/api/target-authorizations',{method:'POST',body:'{}'});assert.equal(response.status,409);assert.equal((await response.json()).category,'OPERATION_CANCELLED');assert.equal(dom.window.document.querySelector('dialog'),null);}finally{globalThis.document=prior;dom.window.close();}
});
