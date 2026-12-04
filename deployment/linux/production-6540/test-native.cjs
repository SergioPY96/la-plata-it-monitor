const fs=require('fs'),path=require('path'),os=require('os'),net=require('net'),assert=require('assert/strict'),{spawn,spawnSync}=require('child_process');
const {chromium}=require('../../../desktop/node_modules/playwright-core');
const root=path.resolve(__dirname,'../../..'),exe=path.join(root,'artifacts/LaPlataITMonitor-6540.exe'),base='https://10.0.111.140:9443',out=path.join(__dirname,'evidence');
let child,browser,page,overview,deviceTraffic=false,diagnosticWrites=0;const errors=[];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,n=300){for(let i=0;i<n;i++){if(await fn())return;await wait(100);}throw Error('Validation deadline');}
(async()=>{try{
 fs.mkdirSync(out,{recursive:true});
 const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-6540-ui-'));
 child=spawn(exe,[],{windowsHide:true,stdio:'ignore',env:{...process.env,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+port,WEBVIEW2_USER_DATA_FOLDER:profile}});
 await until(async()=>{try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port);return true;}catch{return false;}});
 await until(()=>{page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('tauri.localhost'));return !!page;});
 page.on('pageerror',e=>errors.push(e.name+': '+e.message));page.on('dialog',d=>d.dismiss());
 page.on('request',r=>{if(/172\.168\./.test(r.url()))deviceTraffic=true;if(r.method()!=='GET'&&/\/devices\/\d+\/(diagnostics|recordings)/.test(r.url()))diagnosticWrites++;});
 page.on('response',async r=>{if(r.status()!==200||!r.url().endsWith('/api/incidents/overview'))return;try{overview=await r.json();}catch{}});
 await page.waitForSelector('#welcome-title');await page.setViewportSize({width:1280,height:900});
 await page.locator('#server-settings').evaluate(e=>e.open=true);await page.locator('#backend-url').fill(base);await page.locator('#server-form button[type=submit]').click();await page.locator('#server-settings').evaluate(e=>e.open=false);
 await until(()=>overview&&Array.isArray(overview.clock_verifications),600);
 await page.locator('#incidents-tab').click();await page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false');
 const expectedPolicy='paraguay-wall-clock-zone-v3';
 const report={at:new Date().toISOString(),backend:base,policy:expectedPolicy,branches:{},passed:[]};
 assert.equal(await page.evaluate(()=>window.__LA_PLATA_DEV__),false);report.passed.push('Tauri production policy remains disabled');
 for(const branch of [4,5,26]){
  const r=overview.clock_verifications.find(x=>Number(x.branch_number)===branch);assert.ok(r,'missing branch '+branch);assert.equal(r.state,'verified');assert.equal(r.clock_policy,expectedPolicy);assert.equal(r.interval_seconds,900);assert.equal(r.confirmed_level,'normal');assert.equal(r.zone.confirmed_level,'normal');assert.equal(r.zone.state,'verified');assert.equal(r.zone.expected,'UTC-03:00');assert.ok(Math.abs(r.difference_seconds)<=3600);
  const tr=page.locator('[data-clock-device="'+r.device_id+'"]');await tr.waitFor();const text=await tr.innerText();assert.match(text,/Reloj visible:/);assert.match(text,/Zona horaria correcta/);assert.doesNotMatch(text,/Zona horaria incorrecta|11 h 00 min|1 h 30 min|Desfase mayor a 1 hora/);
  report.branches[branch]={deviceId:r.device_id,clockState:r.state,clockLabel:r.label,clockDifferenceSeconds:r.difference_seconds,zoneState:r.zone.state,zoneLabel:r.zone.label,configuredZone:r.zone.configured,expectedZone:r.zone.expected,alertReason:r.alert_reason};
 }
 report.passed.push('Branches 04, 05, and 26 show separate normal clock and timezone status');
 assert.equal(await page.locator('#clock-monitor-list tr').count(),overview.clock_verifications.length);report.passed.push('Clock table row count matches authorized API data');
 assert.equal(deviceTraffic,false);assert.equal(diagnosticWrites,0);assert.deepEqual(errors,[]);report.passed.push('No DVR traffic, diagnostics, configuration writes, or JavaScript errors');
 await page.locator('#clock-monitor').screenshot({path:path.join(out,'clock-policy-6540.png')});
 fs.writeFileSync(path.join(out,'native-results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}catch(e){console.error(e.stack);if(page)await page.screenshot({path:path.join(out,'native-failure.png'),fullPage:true}).catch(()=>{});fs.writeFileSync(path.join(out,'native-failure.json'),JSON.stringify({message:e.message,overview:overview?{clockPolicy:overview.clock_verifications?.[0]?.clock_policy,branches:overview.clock_verifications?.map(x=>x.branch_number)}:null},null,2));process.exitCode=1;}
finally{if(browser)await browser.close().catch(()=>{});if(child&&child.exitCode===null){spawnSync('powershell.exe',['-NoProfile','-Command','(Get-Process -Id '+child.pid+').CloseMainWindow() | Out-Null'],{windowsHide:true,stdio:'ignore'});await wait(700);if(child.exitCode===null)child.kill();}}
})();
