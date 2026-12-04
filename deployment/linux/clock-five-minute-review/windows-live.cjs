const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),assert=require('node:assert/strict'),{spawn,spawnSync}=require('node:child_process');
const {chromium}=require('../../../desktop/node_modules/playwright-core');
const root=path.resolve(__dirname,'../../..'),exe=path.join(root,'artifacts/LaPlataITMonitor-clock5.exe'),out=__dirname,base='https://10.0.111.140:9443';
let child,browser,page,inventory,overview;const userData=fs.mkdtempSync(path.join(require('os').tmpdir(),'laplata-recovery-webview-'));const errors=[],writes=[],direct=[];
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,n=600){for(let i=0;i<n;i++){if(await fn())return;await delay(100);}throw Error('Windows live validation deadline');}
(async()=>{try{
 fs.mkdirSync(out,{recursive:true});const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));
 child=spawn(exe,[],{stdio:'ignore',windowsHide:true,env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:userData,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-address=127.0.0.1 --remote-debugging-port='+port}});
 await until(async()=>{try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port);return true;}catch{return false;}});
 await until(()=>{page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('tauri.localhost'));return !!page;});
 page.on('pageerror',e=>errors.push(e.name));page.on('dialog',d=>d.dismiss());
 page.on('request',r=>{const u=new URL(r.url());if(u.hostname.startsWith('172.168.'))direct.push(r.method());if(u.hostname==='10.0.111.140'&&r.method()!=='GET'&&!u.pathname.startsWith('/api/admin/authorizations'))writes.push({method:r.method(),path:u.pathname});});
 page.on('response',async r=>{try{if(r.status()===200&&/\/api\/devices\?/.test(r.url()))inventory=await r.json();if(r.status()===200&&/\/api\/devices\/\d+\/diagnostic-overview$/.test(r.url()))overview=await r.json();}catch{}});
 await page.waitForSelector('#welcome-title');assert.equal(await page.evaluate(()=>window.__LA_PLATA_DEV__),false);
 await page.locator('#server-settings').evaluate(e=>e.open=true);await page.locator('#backend-url').fill(base);await page.locator('#server-form button[type=submit]').click();await page.locator('#server-settings').evaluate(e=>e.open=false);
 await until(()=>page.locator('#server-status').getAttribute('data-state').then(x=>x==='connected'));
 await until(()=>page.locator('#alerts-refresh').isEnabled());
 let active,history,clocks;
 page.on('response',async r=>{try{if(r.status()===200&&r.url().includes('/api/incidents/overview')){clocks=(await r.json()).clock_verifications;}if(r.status()===200&&r.url().includes('/api/incidents?')){const data=await r.json();if(new URL(r.url()).searchParams.get('status')==='active')active=data;if(new URL(r.url()).searchParams.get('status')==='resolved')history=data;}}catch{}});
 await page.locator('#alerts-refresh').evaluate(e=>{let p=e.closest('details');while(p){p.open=true;p=p.parentElement?.closest('details');}});await page.locator('#alerts-refresh').click();await until(()=>active?.incidents&&clocks?.length);assert.ok(clocks.every(c=>c.interval_seconds===300));assert.match(await page.locator('#clock-monitor').textContent(),/Lectura cada 5 minutos/);
 await page.screenshot({path:path.join(out,'windows-clock5.png'),fullPage:true});
 await page.locator('#incidents-tab').click();await page.locator('#incidents-status').selectOption('resolved');await until(()=>history?.incidents);
 const result={clockIntervalSeconds:300,clocks:clocks.map(c=>({branch:c.branch_number,interval:c.interval_seconds,checked_at:c.checked_at,state:c.state})),at:new Date().toISOString(),nativeProductionPolicy:true,https:true,active:active.incidents.map(i=>({id:i.id,branch:i.branch_number,type:i.problem_type,status:i.status})),resolved:history.incidents.map(i=>({id:i.id,branch:i.branch_number,type:i.problem_type,status:i.status,resolved_at:i.resolved_at})),deviceWrites:writes.length,directDvrRequests:direct.length,javascriptErrors:errors.length};assert.deepEqual(writes,[]);assert.deepEqual(direct,[]);assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'windows-clock5.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}catch(error){if(page)await page.screenshot({path:path.join(out,'windows-live-failure.png'),fullPage:true}).catch(()=>{});console.error(error.message);process.exitCode=1;}
finally{if(browser)await browser.close().catch(()=>{});if(child&&child.exitCode===null){spawnSync('powershell.exe',['-NoProfile','-Command','(Get-Process -Id '+child.pid+').CloseMainWindow() | Out-Null'],{windowsHide:true,stdio:'ignore'});await delay(800);if(child.exitCode===null)child.kill();}try{fs.rmSync(userData,{recursive:true,force:true,maxRetries:5,retryDelay:500});}catch{console.error('Temporary WebView profile cleanup pending');}}})();
