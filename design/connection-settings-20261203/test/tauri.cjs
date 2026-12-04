const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require('../../../desktop/node_modules/playwright-core');
(async()=>{
 const browser=await chromium.connectOverCDP('http://127.0.0.1:19330');
 try{
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().startsWith('http://127.0.0.1:1430/'));assert.ok(page);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.reload();await page.waitForSelector('#workspace-sidebar');
  const config=await page.evaluate(()=>window.__TAURI_INTERNALS__.invoke('auth_lab',{action:'config',body:{}}));assert.equal(new URL(config.server).hostname,'127.0.0.1');
  await page.waitForFunction(()=>document.querySelector('#server-status').dataset.state==='connected');
  const stateBefore=await page.evaluate(()=>({storage:localStorage.getItem('la-plata-it-monitor.backend-url.v1'),session:document.querySelector('#persistent-login').dataset.authenticated}));
  await page.locator('#workspace-settings').click();
  assert.equal(await page.locator('#workspace-settings-screen').isVisible(),true);
  assert.equal(await page.locator('#workspace-settings').getAttribute('aria-current'),'page');
  assert.equal(await page.locator('.header-tools #server-settings').count(),0);assert.equal(await page.locator('#server-settings > summary').count(),0);
  assert.equal(await page.locator('#server-form.connection-popover').count(),0);assert.equal(await page.locator('#server-form').count(),1);
  assert.equal(await page.locator('#backend-url').inputValue(),config.server);
  assert.equal(await page.locator('#backend-url').getAttribute('readonly'),'');
  assert.equal(await page.locator('#server-form button[type=submit]').isVisible(),true);assert.equal(await page.locator('#clear-url').isVisible(),true);
  assert.equal(await page.locator('#server-form button[type=submit]').isDisabled(),true);assert.equal(await page.locator('#clear-url').isDisabled(),true);
  assert.equal(await page.locator('#workspace-connection-status').textContent(),await page.locator('#server-status').textContent());
  const captures=path.join(__dirname,'../captures');
  for(const width of [1366,960,480]){
   await page.setViewportSize({width,height:900});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(captures,'configuration-'+width+'.png'),fullPage:true});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow '+width);
   assert.equal(await page.locator('#server-form').evaluate(n=>getComputedStyle(n).position),'static');
  }
  for(const [tab,section] of [['devices-tab','devices'],['incidents-tab','incidents'],['dashboard-tab','dashboard'],['technical-directory-tab','technical-directory'],['branches-tab','branches']]){
   await page.locator('#'+tab).click();assert.equal(await page.locator('#workspace-settings-screen').isVisible(),false);assert.equal(await page.locator('#'+section).isVisible(),true);await page.locator('#workspace-settings').click();
  }
  assert.deepEqual(await page.evaluate(()=>({storage:localStorage.getItem('la-plata-it-monitor.backend-url.v1'),session:document.querySelector('#persistent-login').dataset.authenticated})),stateBefore);
  assert.deepEqual(errors,[]);await page.setViewportSize({width:1366,height:900});await page.evaluate(()=>scrollTo(0,0));
  fs.writeFileSync(path.join(__dirname,'../TAURI.json'),JSON.stringify({passed:true,screen:'Configuración / Conexión al servidor',viewports:[1366,960,480],originalFormSingle:true,noTopbarServerButton:true,noFloatingForm:true,connectionStatusMirrored:true,labUrlLockPreserved:true,storageUnchanged:true,sessionUnchanged:true,navigationVerified:true,noManualDiagnostics:true,noProductionContact:true,errors,tauriLeftOpen:true},null,2));console.log('Configuration screen passed in Tauri');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
