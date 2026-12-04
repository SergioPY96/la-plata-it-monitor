const fs=require('fs'),assert=require('assert/strict'),{chromium}=require('../../desktop/node_modules/playwright-core');
(async()=>{
 const b=await chromium.connectOverCDP('http://127.0.0.1:54512');
 const p=b.contexts().flatMap(c=>c.pages()).find(p=>p.url().startsWith('http://127.0.0.1:1430/'));assert.ok(p);
 await p.reload();await p.locator('#incidents-tab').click();
 await p.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false'&&/^\d+$/.test(document.getElementById('signal-confirmed-count').textContent),{},{timeout:90000});
 await p.locator('[data-alert-category=signal]').click();
 assert.equal(await p.locator('#alerts-active-workspace h3').textContent(),'Incidencias abiertas');
 const total=Number(await p.locator('#signal-confirmed-count').textContent())+Number(await p.locator('#signal-pending-count').textContent());
 const checks=[];
 async function check(){const shown=await p.locator('[data-alert-incident]').count(),text=await p.locator('#alerts-active-count').textContent();assert.equal(text,shown+' mostradas de '+total+' incidencias de c\u00e1maras abiertas');checks.push({shown,total,text});}
 await check();await p.locator('[data-signal-filter=confirmed]').click();await check();
 const confirmed=await p.locator('[data-alert-incident]').count();
 await p.locator('[data-signal-filter=pending]').click();await check();
 await p.locator('#alerts-filter-branch').selectOption('7');await check();
 await p.locator('#alerts-filter-branch').selectOption('');await p.locator('[data-signal-filter=confirmed]').click();
 fs.mkdirSync(__dirname+'/captures',{recursive:true});const layouts=[];
 for(const width of [1366,960,480]){await p.setViewportSize({width,height:960});await p.locator('#alerts-active-workspace').evaluate(e=>e.scrollIntoView({block:'start'}));await p.screenshot({path:__dirname+'/captures/alerts-'+width+'.png'});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);layouts.push({width,overflow:false});}
 await(await p.context().newCDPSession(p)).send('Emulation.clearDeviceMetricsOverride');await p.locator('#alerts-active-workspace').evaluate(e=>e.scrollIntoView({block:'start'}));await p.bringToFront();
 fs.writeFileSync(__dirname+'/RESULTADO.json',JSON.stringify({at:new Date().toISOString(),confirmed,total,checks,layouts,devLeftOpen:true},null,2));console.log('Native Tauri validated; Dev left open.');process.exit(0);
})().catch(e=>{console.error(e.stack);process.exit(1)});
