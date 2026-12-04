const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),os=require('node:os'),assert=require('node:assert/strict'),{spawn,spawnSync}=require('node:child_process');
const {chromium}=require('../../../../desktop/node_modules/playwright-core');
const root=path.resolve(__dirname,'../../../..'),base='https://10.0.111.140:9443',profile=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-dvr-admin-live-'));
const expected=JSON.parse(fs.readFileSync(path.join(__dirname,'APPLIED.json'))).api;
let child,browser,page,last;const errors=[],writes=[],direct=[],reads=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));async function until(fn){const end=Date.now()+45000;while(Date.now()<end){if(await fn())return;await sleep(100);}throw Error('Native DVR inventory deadline');}
(async()=>{try{
 const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 child=spawn(path.join(root,'artifacts/LaPlataITMonitor-dvr-administration-r2.exe'),[],{stdio:'ignore',windowsHide:true,env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:profile,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-address=127.0.0.1 --remote-debugging-port='+port}});
 await until(async()=>{try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:1000});return true;}catch{return false;}});await until(()=>{page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('tauri.localhost'));return !!page;});
 page.on('pageerror',()=>errors.push('javascript_error'));page.on('request',r=>{const u=new URL(r.url());if(u.hostname.startsWith('172.168.'))direct.push(r.method());if(u.hostname==='10.0.111.140'){reads.push({method:r.method(),path:u.pathname});if(!['GET','OPTIONS'].includes(r.method())&&!u.pathname.startsWith('/api/admin/authorizations')&&u.pathname!=='/api/admin/sessions')writes.push(r.method()+' '+u.pathname);}});
 page.on('response',async r=>{try{if(r.status()===200&&new URL(r.url()).pathname==='/api/inventory/dvr-overview')last=await r.json();}catch{}});
 assert.equal(await page.evaluate(()=>globalThis.__LA_PLATA_DEV__),false);assert.equal(await page.locator('#global-interval-panel').count(),0);
 await page.locator('#server-settings').evaluate(e=>e.open=true);await page.locator('#backend-url').fill(base);await page.locator('#server-form button[type=submit]').evaluate(e=>e.click());await page.locator('#server-settings').evaluate(e=>e.open=false);
 await until(()=>page.locator('#server-status').getAttribute('data-state').then(x=>x==='connected'));await page.locator('#devices-tab').evaluate(e=>e.click());
 await until(()=>page.locator('#dvr-inventory-registered').textContent().then(x=>x===String(expected.summary.registered_dvrs)));await until(()=>page.locator('#dvr-inventory').getAttribute('data-stale').then(x=>x==='false'));
 assert.equal(await page.locator('#dvr-inventory-enabled').innerText(),String(expected.summary.enabled_dvrs));assert.equal(await page.locator('#dvr-inventory-pending').innerText(),String(expected.summary.pending_branches));assert.equal(await page.locator('#inventory-token').inputValue(),'');
 assert.match(await page.locator('#inventory-native-status').textContent(),/autorizad/i);
 await until(()=>!!last?.branches?.some(b=>b.devices.some(d=>d.observation.checked_at)));
 const checked=last.branches.flatMap(b=>b.devices).find(d=>d.observation.checked_at);
 const formattedCheck=await page.evaluate(async stamp=>(await import('/js/recordings-presentation.js')).formatRecordingDate(stamp),checked.observation.checked_at);
 assert.ok((await page.locator('tr[data-dvr-id="'+checked.id+'"]').locator('td').nth(6).innerText()).includes(formattedCheck));
 console.log('PHASE=inventory_summary_dates_authorization');await page.screenshot({path:path.join(__dirname,'windows-dvr-administration.png'),fullPage:true});
 const branchNumbers=new Set(),devices=new Map();
 for(let offset=0;offset<65;offset+=10){await until(()=>last?.offset===offset&&last.total===65);for(const b of last.branches){branchNumbers.add(b.number);for(const d of b.devices)devices.set(String(d.id),d);}if(offset+10<65){await page.locator('#dvr-inventory-next').evaluate(e=>e.click());await until(()=>last?.offset===offset+10);await until(()=>page.locator('#dvr-inventory').getAttribute('aria-busy').then(x=>x==='false'));}}
 console.log('PHASE=all_65_branches');assert.equal(branchNumbers.size,65);assert.equal(devices.size,expected.summary.registered_dvrs);const intervals={};for(const d of devices.values())intervals[d.monitoring.interval_seconds]=(intervals[d.monitoring.interval_seconds]||0)+1;assert.deepEqual(intervals,expected.intervals);
 await page.locator('#dvr-inventory-presence').selectOption('pending');await until(()=>last?.total===expected.summary.pending_branches&&last.offset===0);await until(()=>page.locator('[data-dvr-add="46"]').isEnabled());
 await page.locator('[data-dvr-add="46"]').evaluate(e=>e.click());await page.locator('#device-detection-form').waitFor({state:'visible'});assert.equal(await page.locator('#detection-branch').inputValue(),'46');assert.equal(await page.locator('#detection-ip').inputValue(),'172.168.146.8');await page.locator('#detection-cancel').evaluate(e=>e.click());
 await page.locator('#incidents-tab').evaluate(e=>e.click());await until(()=>page.locator('#incident-category-cards').getAttribute('data-stale').then(x=>x==='false'));const alerts=await page.locator('[data-alert-category] strong').allTextContents();assert.equal(alerts.length,4);assert.ok(alerts.every(x=>/^\d+$/.test(x)));
 await page.locator('#devices-tab').evaluate(e=>e.click());await page.screenshot({path:path.join(__dirname,'windows-dvr-pending.png'),fullPage:true});
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(direct,[]);assert.ok(reads.every(x=>!x.path.includes('/diagnostics')&&!/\/(diagnose|verify|detections)$/.test(x.path)));
 const result={at:new Date().toISOString(),native:true,productionPolicy:true,https:true,authorizationRestoredWithoutLogin:true,registeredDvrs:devices.size,listedBranches:branchNumbers.size,lastCheckVerified:true,lastCheckSample:{deviceId:checked.id,utc:checked.observation.checked_at,paraguay:formattedCheck},pendingBranches:expected.summary.pending_branches,intervals,alertsReadable:true,alertCounts:alerts,pendingFormOpenedWithoutRegistration:true,pendingGlobalPanelExcluded:true,unexpectedWrites:0,directDvrRequests:0,javascriptErrors:0,profileRetained:profile};
 fs.writeFileSync(path.join(__dirname,'WINDOWS-LIVE.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
 }catch(error){if(page)await page.screenshot({path:path.join(__dirname,'windows-live-failure.png'),fullPage:true}).catch(()=>{});console.error(error.message);process.exitCode=1;}
 finally{await browser?.close().catch(()=>{});if(child&&child.exitCode===null){spawnSync('powershell.exe',['-NoProfile','-Command','(Get-Process -Id '+child.pid+').CloseMainWindow() | Out-Null'],{stdio:'ignore',windowsHide:true});await sleep(1000);if(child.exitCode===null)child.kill();}/* Keep this profile; do not force recursive cleanup. */}
})();
