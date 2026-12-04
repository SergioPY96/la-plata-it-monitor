const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require('../../../desktop/node_modules/playwright-core');
(async()=>{
 const browser=await chromium.connectOverCDP('http://127.0.0.1:19330');
 try{
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().startsWith('http://127.0.0.1:1430/'));assert.ok(page);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.reload();await page.waitForSelector('#workspace-sidebar');await page.waitForFunction(()=>document.querySelector('#server-status').dataset.state==='connected');
  const initial=await page.evaluate(()=>({session:document.querySelector('#persistent-login').dataset.authenticated,url:localStorage.getItem('la-plata-it-monitor.backend-url.v1')}));
  const cases=[];
  async function measure(module,width,height){
   await page.evaluate(()=>scrollTo(0,0));
   const m=await page.evaluate(()=>{
    const main=document.querySelector('main'),footer=main.querySelector(':scope>footer'),r=footer.getBoundingClientRect(),mainRect=main.getBoundingClientRect();
    const previous=Math.max(...[...main.children].filter(n=>n!==footer&&getComputedStyle(n).display!=='none').map(n=>n.getBoundingClientRect().bottom));
    return {footerTop:r.top,footerBottom:r.bottom,previousBottom:previous,mainBottom:mainRect.bottom,paddingBottom:parseFloat(getComputedStyle(main).paddingBottom),footerPadding:parseFloat(getComputedStyle(footer).paddingTop),position:getComputedStyle(footer).position,viewportHeight:innerHeight,scrollHeight:document.documentElement.scrollHeight,pageWidth:document.documentElement.scrollWidth,viewportWidth:innerWidth};
   });
   assert.equal(m.position,'static',module);assert.ok(m.footerTop>=m.previousBottom-1,'overlap '+module);assert.ok(m.footerPadding>=24,'separation '+module);
   assert.ok(Math.abs(m.footerBottom-(m.mainBottom-m.paddingBottom))<=1,'footer not at main bottom '+module);
   assert.ok(m.footerBottom>=height-m.paddingBottom-1,'short-content footer too high '+module);
   assert.ok(m.pageWidth<=m.viewportWidth+2,'page overflow '+module);
   cases.push({module,width,height,...m});
  }
  for(const [width,height] of [[1366,900],[960,900],[480,900],[480,600]]){
   await page.setViewportSize({width,height});
   for(const [tab,module] of [['dashboard-tab','Panel general'],['branches-tab','Sucursales'],['technical-directory-tab','Directorio técnico'],['devices-tab','Inventario DVR'],['incidents-tab','Alertas'],['workspace-settings','Configuración']]){
    await page.locator('#'+tab).click();await measure(module,width,height);
    if(height===900&&(tab==='workspace-settings'||tab==='technical-directory-tab'))await page.screenshot({path:path.join(__dirname,'../captures',tab+'-'+width+'.png'),fullPage:true});
   }
   await page.locator('#devices-tab').click();
   for(const [tab,module] of [['devices-diagnostics-tab','Diagnósticos'],['devices-administration-tab','Administración']]){await page.locator('#'+tab).click();await measure(module,width,height);}
   if(await page.locator('#device-detect').isEnabled()){
    await page.locator('#device-detect').click();await measure('Administración / formulario largo',width,height);await page.locator('#detection-cancel').click();
   }
  }
  assert.ok(cases.some(c=>c.module==='Configuración'&&c.width===1366&&c.scrollHeight<=c.height+1),'no short-content case verified');
  assert.ok(cases.some(c=>c.scrollHeight>c.height+100),'no long-content case verified');
  assert.deepEqual(await page.evaluate(()=>({session:document.querySelector('#persistent-login').dataset.authenticated,url:localStorage.getItem('la-plata-it-monitor.backend-url.v1')})),initial);
  assert.deepEqual(errors,[]);await page.setViewportSize({width:1366,height:900});await page.locator('#workspace-settings').click();await page.evaluate(()=>scrollTo(0,0));
  fs.writeFileSync(path.join(__dirname,'../TAURI.json'),JSON.stringify({passed:true,cases,errors,sessionAndUrlUnchanged:true,noManualDiagnostics:true,noProductionContact:true,tauriLeftOpen:'Configuración'},null,2));console.log(JSON.stringify({passed:true,cases:cases.length,tauriLeftOpen:'Configuración'}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
