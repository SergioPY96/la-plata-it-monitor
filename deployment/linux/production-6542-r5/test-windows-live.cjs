const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),assert=require('node:assert/strict'),{spawn,spawnSync}=require('node:child_process');
const {chromium}=require('../../../desktop/node_modules/playwright-core');
const root=path.resolve(__dirname,'../../..'),exe=path.join(root,'artifacts/LaPlataITMonitor-6542-r5.exe'),out=path.join(__dirname,'evidence'),base='https://10.0.111.140:9443';
let child,browser,page,inventory,overview;const errors=[],writes=[],direct=[];
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,n=600){for(let i=0;i<n;i++){if(await fn())return;await delay(100);}throw Error('Windows live validation deadline');}
(async()=>{try{
 fs.mkdirSync(out,{recursive:true});const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));
 child=spawn(exe,[],{stdio:'ignore',windowsHide:true,env:{...process.env,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-address=127.0.0.1 --remote-debugging-port='+port}});
 await until(async()=>{try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port);return true;}catch{return false;}});
 await until(()=>{page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('tauri.localhost'));return !!page;});
 page.on('pageerror',e=>errors.push(e.name));page.on('dialog',d=>d.dismiss());
 page.on('request',r=>{const u=new URL(r.url());if(u.hostname.startsWith('172.168.'))direct.push(r.method());if(u.hostname==='10.0.111.140'&&r.method()!=='GET'&&!u.pathname.startsWith('/api/admin/authorizations'))writes.push({method:r.method(),path:u.pathname});});
 page.on('response',async r=>{try{if(r.status()===200&&/\/api\/devices\?/.test(r.url()))inventory=await r.json();if(r.status()===200&&/\/api\/devices\/\d+\/diagnostic-overview$/.test(r.url()))overview=await r.json();}catch{}});
 await page.waitForSelector('#welcome-title');assert.equal(await page.evaluate(()=>window.__LA_PLATA_DEV__),false);
 await page.locator('#server-settings').evaluate(e=>e.open=true);await page.locator('#backend-url').fill(base);await page.locator('#server-form button[type=submit]').click();await page.locator('#server-settings').evaluate(e=>e.open=false);
 await until(()=>page.locator('#server-status').getAttribute('data-state').then(x=>x==='connected'));
 await page.locator('#devices-tab').click();await page.getByRole('button',{name:'Actualizar inventario',exact:true}).click();await until(()=>inventory?.devices?.length>0);
 const inventoryCount=inventory.devices.length; const selected=inventory.devices.find(x=>x.device_type==='dvr');assert.ok(selected);
 await until(()=>page.locator('#inventory-auth-status').textContent().then(x=>x.includes('autorizada')));
 await page.locator('[data-device-id="'+selected.id+'"]').click();await page.waitForSelector('#device-detail',{state:'visible'});
 await until(()=>page.locator('#diagnostic-overview').isEnabled());await page.locator('#diagnostic-overview').click();await until(()=>overview?.diagnostic?.storage?.hdd_event_monitoring);
 const state=overview.diagnostic.storage.hdd_event_monitoring.state;assert.ok(['unverified','normal','error_confirmed'].includes(state));
 await page.waitForSelector('#diagnostic-overview-result',{state:'visible'});assert.match(await page.locator('#diagnostic-overview-storage').innerText(),/HDD|disco/i);
 assert.deepEqual(writes,[]);assert.deepEqual(direct,[]);assert.deepEqual(errors,[]);
 await page.locator('#dashboard-tab').click();await until(()=>page.locator('#dashboard-count-monitored').textContent().then(x=>/^\d+$/.test(x.trim()) && Number(x.trim())>0));
 assert.equal(await page.locator('#backend-url').inputValue(),base);await page.screenshot({path:path.join(out,'windows-6542-dashboard.png'),fullPage:true});
 const result={at:new Date().toISOString(),exe,backend:base,nativeProductionPolicy:true,httpsValidatedByWindows:true,administrativeAuthorizationRestored:true,inventoryTotal:inventoryCount,storedHddEventState:state,storedOverviewReadable:true,loginScreenRequired:false,deviceWrites:writes.length,directDvrRequests:direct.length,javascriptErrors:errors.length};
 fs.writeFileSync(path.join(out,'windows-live.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}catch(error){if(page)await page.screenshot({path:path.join(out,'windows-live-failure.png'),fullPage:true}).catch(()=>{});console.error(error.message);process.exitCode=1;}
finally{if(browser)await browser.close().catch(()=>{});if(child&&child.exitCode===null){spawnSync('powershell.exe',['-NoProfile','-Command','(Get-Process -Id '+child.pid+').CloseMainWindow() | Out-Null'],{windowsHide:true,stdio:'ignore'});await delay(800);if(child.exitCode===null)child.kill();}}})();
