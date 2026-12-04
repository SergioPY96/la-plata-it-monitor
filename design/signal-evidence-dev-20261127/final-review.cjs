const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{chromium}=require('../../desktop/node_modules/playwright-core');const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const port=JSON.parse(fs.readFileSync(__dirname+'/DEV-PORT.json')).port,b=await chromium.connectOverCDP('http://127.0.0.1:'+port),p=b.contexts().flatMap(c=>c.pages()).find(p=>p.url().startsWith('http://127.0.0.1:1430/'));assert.ok(p);
 await p.unrouteAll({behavior:'wait'});await p.reload();await p.locator('#incidents-tab').click();
 async function settled(){for(let n=0;n<800;n++){if(await p.locator('#incidents').getAttribute('aria-busy')==='false'&&await p.locator('#signal-confirmed-count').textContent()!=='—')return;await wait(100)}throw Error('Official Dev timeout');}
 await settled();await p.locator('[data-alert-category=signal]').click();
 assert.equal(await p.locator('[data-signal-filter=confirmed] span').textContent(),'Pérdida de señal confirmada');assert.equal(await p.locator('[data-signal-filter=pending] span').textContent(),'Incidencia abierta · Verificación pendiente');
 const layouts=[];for(const width of [1366,960,480]){
  await p.setViewportSize({width,height:960});await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:__dirname+'/captures/alerts-'+width+'.png'});
  await p.locator('#alerts-active-workspace').evaluate(e=>e.scrollIntoView({block:'start'}));await p.screenshot({path:__dirname+'/captures/evidence-'+width+'.png'});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);layouts.push({width,pageOverflow:false});
 }
 await p.setViewportSize({width:1366,height:960});await p.locator('#alerts-filter-branch').selectOption('7');await p.locator('#alerts-filter-evidence').selectOption('pending');await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:__dirname+'/captures/sucursal07-full.png',fullPage:true});
 const old=require('./NATIVE-REVIEW.json'),until=Date.parse(old.initial.at)+245000;while(Date.now()<until)await wait(Math.min(15000,until-Date.now()));
 const role=await p.evaluate(base=>__TAURI_INTERNALS__.invoke('reader_get',{server:base,path:'/inventory/access'}),'https://10.0.111.140:9443');assert.equal(role.read_only,true);assert.equal(role.write_enabled,false);
 await p.locator('#incidents-refresh').click();await settled();assert.equal(await p.locator('#alerts-filter-branch').inputValue(),'7');assert.equal(await p.locator('#alerts-filter-evidence').inputValue(),'pending');
 await p.locator('#alerts-filter-branch').selectOption('');await p.locator('#alerts-filter-evidence').selectOption('');const counts=await p.evaluate(()=>({confirmed:Number(document.getElementById('signal-confirmed-count').textContent),pending:Number(document.getElementById('signal-pending-count').textContent),rows:document.querySelectorAll('[data-alert-incident]').length}));assert.equal(counts.rows,counts.confirmed+counts.pending);
 await p.evaluate(()=>scrollTo(0,0));await p.bringToFront();
 fs.writeFileSync(__dirname+'/FINAL-REVIEW.json',JSON.stringify({at:new Date().toISOString(),identity:'com.laplata.itmonitor.dev',officialFrontend:true,noInstrumentation:true,readOnly:true,counts,layouts,successfulReadAfterSeconds:Math.floor((Date.now()-Date.parse(old.initial.at))/1000),filtersPreservedAfterSessionLifetime:true,productionChanged:false},null,2));
 // Restore native window sizing after viewport checks, leaving Dev open.
 await(await p.context().newCDPSession(p)).send('Emulation.clearDeviceMetricsOverride');await p.locator('#alerts-active-workspace').evaluate(e=>e.scrollIntoView({block:'start'}));await p.bringToFront();console.log('Official Dev remains open on Alerts; reader refresh and layouts verified.');process.exit(0);
})().catch(e=>{console.error(e.stack);process.exit(1)});
