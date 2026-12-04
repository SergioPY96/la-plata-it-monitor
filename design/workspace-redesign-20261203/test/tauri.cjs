const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require('../../../desktop/node_modules/playwright-core');
(async()=>{
 const browser=await chromium.connectOverCDP('http://127.0.0.1:19330');
 try{
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().startsWith('http://127.0.0.1:1430/'));
  assert.ok(page);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.reload();
  const rpc=(action,body={})=>page.evaluate(({action,body})=>window.__TAURI_INTERNALS__.invoke('auth_lab',{action,body}),{action,body});
  const cfg=await rpc('config');assert.equal(new URL(cfg.server).hostname,'127.0.0.1');
  // Reset only the fictitious lab session, never an installed client profile.
  if((await rpc('refresh_access')).authenticated){await rpc('logout');await page.reload();}
  await page.waitForSelector('#auth-status',{state:'attached'});
  await page.waitForSelector('#workspace-sidebar');
  await page.waitForFunction(()=>document.querySelector('#auth-status').textContent.includes('Consulta sin login'));
  assert.equal(await page.locator('#persistent-login').isVisible(),false);
  assert.equal(await page.locator('#workspace-sidebar #dashboard-tab').count(),1);
  assert.equal(await page.locator('#workspace-session').isVisible(),true);
  await page.waitForFunction(()=>document.querySelector('#dashboard-count-dvrs').textContent==='3');
  await page.locator('#dashboard-authorize').click();
  assert.equal(await page.locator('#devices-administration-tab').getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('#persistent-form').isVisible(),true);
  assert.equal(await page.locator('#persistent-user').evaluate(n=>n===document.activeElement),true);
  assert.equal(await page.locator('#inventory-native').isVisible(),false);
  assert.equal(await page.locator('#inventory-auth-status').isVisible(),false);
  assert.equal((await rpc('api_request',{server:cfg.server,path:'/api/inventory/access',method:'GET'})).body.write_enabled,false);
  await assert.rejects(rpc('api_request',{server:cfg.server,path:'/api/devices/1',method:'PATCH',body:{name:'must-not-change'}}));
  const capture=async label=>{for(const width of [1366,960,480]){await page.setViewportSize({width,height:900});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(__dirname,'../captures',label+'-'+width+'.png'),fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal page overflow '+width);}};
  await capture('login');
  await page.locator('#persistent-user').fill('soporte.lab');await page.locator('#persistent-password').fill('Solo laboratorio local 2026!');await page.locator('#persistent-form button').click();
  await page.waitForFunction(()=>document.querySelector('#auth-status').textContent.includes('Administración autenticada'));
  assert.equal(await page.locator('#persistent-signin').isVisible(),false);assert.equal(await page.locator('#persistent-logout').isVisible(),true);
  assert.equal((await rpc('api_request',{server:cfg.server,path:'/api/inventory/access',method:'GET'})).body.write_enabled,true);
  const checksBefore=(await rpc('api_request',{server:cfg.server,path:'/api/devices/1/checks',method:'GET'})).body.checks;
  for(const [tab,section] of [['dashboard-tab','dashboard'],['branches-tab','branches'],['technical-directory-tab','technical-directory'],['incidents-tab','incidents'],['devices-tab','devices']]){await page.locator('#'+tab).click();assert.equal(await page.locator('#'+section).isVisible(),true);}
  await page.locator('#devices-administration-tab').click();
  await page.waitForFunction(()=>!document.querySelector('#device-detect').disabled&&!document.querySelector('#device-new').disabled);
  await page.locator('#device-detect').click();await page.locator('#device-new').click();
  assert.equal(await page.locator('#workspace-detection #device-detection-form').isVisible(),true);
  assert.equal(await page.locator('#workspace-registration #device-form').isVisible(),true);
  await capture('forms');
  await page.reload();await page.waitForSelector('#persistent-logout',{state:'attached'});
  await page.waitForFunction(()=>document.querySelector('#auth-status').textContent.includes('Administración autenticada'));
  await page.locator('#devices-tab').click();await page.locator('#devices-administration-tab').click();
  assert.equal(await page.locator('#persistent-signin').isVisible(),false);await capture('authenticated');
  await page.locator('#persistent-logout').click();await page.waitForFunction(()=>document.querySelector('#auth-status').textContent.includes('Consulta sin login'));
  await page.waitForFunction(()=>document.querySelector('#device-edit').disabled===true);
  assert.equal(await page.locator('#persistent-form').isVisible(),true);
  assert.equal((await rpc('api_request',{server:cfg.server,path:'/api/inventory/access',method:'GET'})).body.write_enabled,false);
  await page.locator('#dashboard-tab').click();assert.equal(await page.locator('#persistent-login').isVisible(),false);
  await page.locator('#devices-tab').click();await page.locator('#devices-administration-tab').click();
  await page.setViewportSize({width:1366,height:900});
  await page.locator('#persistent-user').fill('soporte.lab');await page.locator('#persistent-password').fill('Solo laboratorio local 2026!');await page.locator('#persistent-form button').click();
  await page.waitForFunction(()=>document.querySelector('#workspace-session').textContent.includes('Sesión verificada'));
  assert.deepEqual((await rpc('api_request',{server:cfg.server,path:'/api/devices/1/checks',method:'GET'})).body.checks,checksBefore);
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(__dirname,'../TAURI.json'),JSON.stringify({passed:true,viewerWithoutLogin:true,sidebarModulesVerified:true,originalDetectionAndRegistrationFormsVerified:true,storedChecksUnchanged:true,formOnlyInAdministration:true,login:true,dpapiRestorationAfterReload:true,logout:true,serverWritesRejectedWithoutSession:true,viewports:[1366,960,480],manualDiagnosticsExecuted:0,productionContact:false,tauriLeftOpen:'Dispositivos / Administración; sesión ficticia activa, login oculto',errors},null,2));
  console.log('Tauri validation passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
