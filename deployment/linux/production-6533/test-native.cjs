const fs=require('fs'),path=require('path'),os=require('os'),net=require('net'),assert=require('assert/strict'),{spawn,spawnSync}=require('child_process');
const {chromium}=require('../../../desktop/node_modules/playwright-core'),root=path.resolve(__dirname,'../../..'),base='https://10.0.111.140:9443',exe=path.join(root,'artifacts/LaPlataITMonitor-6533.exe'),out=path.join(__dirname,'evidence');
let browser,child,page,overview,polls=0,unexpectedDeviceTraffic=false,diagnosticWrites=0,unsafeAuthorization=false;const cases=[],errors=[];
const wait=ms=>new Promise(r=>setTimeout(r,ms));async function until(fn,n=240){for(let i=0;i<n;i++){if(await fn())return;await wait(100);}throw Error('UI validation deadline');}
async function step(name,fn){await fn();cases.push(name);console.log('PASS '+name);}
(async()=>{try{
 const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-6533-ui-'));
 child=spawn(exe,[],{windowsHide:true,stdio:'ignore',env:{...process.env,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+port,WEBVIEW2_USER_DATA_FOLDER:profile}});
 await until(async()=>{try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port);return true;}catch{return false;}});
 await until(()=>{page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('tauri.localhost'));return !!page;});
 page.on('pageerror',e=>errors.push(e.name));page.on('dialog',d=>d.dismiss());
 page.on('request',req=>{if(/172\.168\./.test(req.url()))unexpectedDeviceTraffic=true;if(req.method()!=='GET'&&/\/devices\/\d+\/(diagnostics|recordings)/.test(req.url()))diagnosticWrites++;const auth=req.headers().authorization;if(auth&&!auth.startsWith('Bearer lpsession_'))unsafeAuthorization=true;});
 page.on('response',async res=>{if(res.url().endsWith('/api/incidents/overview')&&res.status()===200){overview=await res.json();polls++;}});
 await page.waitForSelector('#alerts-count-active',{state:'attached'});await page.setViewportSize({width:1280,height:960});
 if(await page.locator('#server-settings').getAttribute('open')===null)await page.locator('#server-settings > summary').click();
 await page.locator('#backend-url').fill(base);await page.locator('#server-form button[type=submit]').click();
 await page.waitForFunction(()=>document.getElementById('server-status').dataset.state==='connected');
 await step('Windows opens current alerts with automatic DPAPI authorization and HTTPS',async()=>{
  await page.waitForFunction(()=>document.getElementById('alerts-summary').dataset.stale==='false',{timeout:30000});await until(()=>!!overview);
  assert.equal(await page.locator('#alerts-count-active').innerText(),String(overview.summary.active_incidents));assert.equal(await page.locator('#alerts-count-branches').innerText(),String(overview.summary.branches_affected));assert.equal(await page.locator('#alerts-count-recording').innerText(),String(overview.summary.recording_problems));assert.equal(overview.read_only,true);assert.deepEqual(await page.evaluate(()=>{const d=Object.getOwnPropertyDescriptor(window,'__LA_PLATA_DEV__');return {value:d?.value,writable:d?.writable,configurable:d?.configurable};}),{value:false,writable:false,configurable:false});await page.setViewportSize({width:960,height:720});await page.evaluate(()=>window.scrollTo(0,0));for(const id of ['branches','active','offline','signal','hdd','recording']){const box=await page.locator('#alerts-count-'+id).boundingBox();assert.ok(box&&box.y>=0&&box.y+box.height<=720,'Counter must be visible on opening: '+id);}
  await page.screenshot({path:path.join(out,'windows-summary.png'),fullPage:true});
 });
 await step('Branch08 identifies device IP, channel04, priority, start date and duration',async()=>{
  await page.locator('#incidents-tab').click();await page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false');
  await page.locator('#incidents-branch').selectOption('8');await page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false');
  assert.match(await page.locator('#incidents-list').innerText(),/172\.168\.108\.8/);assert.match(await page.locator('#incidents-list').innerText(),/Canal 04/);
  await page.locator('#incidents-list [data-incident-id]').first().click();await page.waitForFunction(()=>!document.getElementById('incident-detail').hidden&&document.getElementById('incidents').getAttribute('aria-busy')==='false');
  const facts=await page.locator('#incident-facts').innerText();assert.match(facts,/Primera detección/);assert.match(facts,/Última detección/);assert.match(facts,/Duración/);assert.match(await page.locator('#incident-events').innerText(),/Falla nuevamente detectada/);
  fs.writeFileSync(path.join(out,'windows-branch08.txt'),await page.locator('#incidents').innerText());await page.screenshot({path:path.join(out,'windows-branch08.png'),fullPage:true});
 });
 await step('Recording partial checks and motion/unknown policy appear without fabricated alarms',async()=>{
  await page.locator('#alerts-summary details').evaluate(el=>el.open=true);const text=await page.locator('#alerts-verifications').innerText();assert.match(text,/Sucursal 08/);assert.match(text,/Sucursal 65/);assert.match(text,/parcial/);assert.match(text,/sin política continua confirmada/);
  fs.writeFileSync(path.join(out,'windows-recording-verifications.txt'),text);
 });
 await step('Thirty-second automatic refresh reads stored data without manual DVR queries',async()=>{
  const before=polls;await page.waitForResponse(r=>r.url().endsWith('/api/incidents/overview')&&r.status()===200,{timeout:45000});await until(()=>polls>before);assert.equal(unexpectedDeviceTraffic,false);assert.equal(diagnosticWrites,0);assert.equal(unsafeAuthorization,false);assert.deepEqual(errors,[]);
 });
 await step('Compact Windows layout retains counters without page overflow',async()=>{
  await page.setViewportSize({width:640,height:900});await page.locator('#alerts-summary details').evaluate(el=>el.open=false);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));assert.equal(await page.locator('#alerts-count-active').isVisible(),true);await page.screenshot({path:path.join(out,'windows-compact.png'),fullPage:true});
 });
 fs.writeFileSync(path.join(out,'windows-native.json'),JSON.stringify({at:new Date().toISOString(),passed:cases.length,cases,overviewPolls:polls,realDvrRequestsFromClient:0,diagnosticWrites,unsafeAuthorization,javascriptErrors:errors,summary:overview.summary,executable:exe},null,2));console.log(JSON.stringify({passed:cases.length,summary:overview.summary}));
 }catch(e){fs.writeFileSync(path.join(out,'windows-native-failure.json'),JSON.stringify({errorType:e.name,message:String(e.message).slice(0,400),passed:cases.length}));console.error(e.stack);process.exitCode=1;}
 finally{if(browser)await browser.close().catch(()=>{});if(child&&child.exitCode===null){spawnSync('powershell.exe',['-NoProfile','-Command','(Get-Process -Id '+child.pid+').CloseMainWindow() | Out-Null'],{windowsHide:true,stdio:'ignore'});await wait(700);if(child.exitCode===null)child.kill();}}
})();
