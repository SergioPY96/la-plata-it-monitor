const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require('../../../desktop/node_modules/playwright-core');
(async()=>{const browser=await chromium.connectOverCDP('http://127.0.0.1:19330');try{
 const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().startsWith('http://127.0.0.1:1430/'));assert.ok(page);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.reload();await page.waitForSelector('#workspace-sidebar');await page.locator('#devices-tab').click();await page.locator('#devices-administration-tab').click();await page.waitForFunction(()=>!document.querySelector('#device-detect').disabled&&!document.querySelector('#device-new').disabled);
 for(const width of [1366,960,480]){
  await page.setViewportSize({width,height:900});await page.evaluate(()=>scrollTo(0,0));
  for(const id of ['workspace-detection','workspace-registration'])assert.equal(await page.locator('#'+id).isVisible(),false);
  const gap=await page.evaluate(()=>{const a=document.querySelector('#workspace-quick').getBoundingClientRect(),b=document.querySelector('#workspace-configuration').getBoundingClientRect();return b.top-a.bottom;});assert.ok(gap>=0&&gap<=17,'empty card row remains');
  await page.screenshot({path:path.join(__dirname,'../captures','administration-'+width+'.png'),fullPage:true});
  await page.locator('#device-detect').click();assert.equal(await page.locator('#workspace-detection #device-detection-form').isVisible(),true);assert.equal(await page.locator('#workspace-detection>.workspace-card-hint').isVisible(),false);await page.locator('#detection-cancel').click();assert.equal(await page.locator('#workspace-detection').isVisible(),false);
  await page.locator('#device-new').click();assert.equal(await page.locator('#workspace-registration #device-form').isVisible(),true);assert.equal(await page.locator('#workspace-registration>.workspace-card-hint').isVisible(),false);await page.locator('#device-cancel').click();assert.equal(await page.locator('#workspace-registration').isVisible(),false);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 }
 assert.deepEqual(errors,[]);await page.setViewportSize({width:1366,height:900});await page.evaluate(()=>scrollTo(0,0));fs.writeFileSync(path.join(__dirname,'../TAURI.json'),JSON.stringify({passed:true,viewports:[1366,960,480],emptyCardsHidden:true,noEmptyGridRow:true,existingFormsOpenAndClose:true,noFormsSubmitted:true,productionChanged:false,tauriLeftOpen:'Dispositivos / Administración',errors},null,2));console.log('Compact Administration passed');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
