const fs=require('fs'),path=require('path'),os=require('os'),net=require('net'),assert=require('assert/strict'),{spawn,spawnSync}=require('child_process');
const {chromium}=require('../../../desktop/node_modules/playwright-core'),root=path.resolve(__dirname,'../../..'),exe=path.join(root,'artifacts/LaPlataITMonitor-6538.exe'),base='https://10.0.111.140:9443',out=path.join(__dirname,'evidence');
let child,browser,page,overview,dashboard,active,polls=0,deviceTraffic=false,writes=0;const cases=[],errors=[];
const wait=ms=>new Promise(r=>setTimeout(r,ms));async function until(fn,n=300){for(let i=0;i<n;i++){if(await fn())return;await wait(100);}throw Error('Validation deadline');}
async function step(name,fn){await fn();cases.push(name);console.log('PASS '+name);}
(async()=>{try{
 const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-6538-ui-'));
 child=spawn(exe,[],{windowsHide:true,stdio:'ignore',env:{...process.env,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+port,WEBVIEW2_USER_DATA_FOLDER:profile}});
 await until(async()=>{try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port);return true;}catch{return false;}});
 await until(()=>{page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('tauri.localhost'));return !!page;});
 page.on('requestfailed',r=>console.log('REQUEST_FAILED '+new URL(r.url()).pathname+' '+r.failure()?.errorText));page.on('pageerror',e=>errors.push(e.name+': '+e.message));page.on('dialog',d=>d.dismiss());
 page.on('request',r=>{if(/172\.168\./.test(r.url()))deviceTraffic=true;if(r.method()!=='GET'&&/\/devices\/\d+\/(diagnostics|recordings)/.test(r.url()))writes++;});
 page.on('response',async r=>{if(r.status()!==200)return;const u=r.url();if(u.endsWith('/api/incidents/overview')){overview=await r.json();polls++;}else if(u.includes('/api/dashboard?'))dashboard=await r.json();else if(u.includes('/api/incidents?status=active&origin=automatic'))active=await r.json();});
 await page.waitForSelector('#welcome-title');await page.setViewportSize({width:960,height:720});
 await page.locator('#server-settings').evaluate(e=>e.open=true);await page.locator('#backend-url').fill(base);await page.locator('#server-form button[type=submit]').click();await page.locator('#server-settings').evaluate(e=>e.open=false);
 await page.waitForFunction(()=>document.getElementById('alerts-summary').dataset.stale==='false'&&document.getElementById('dashboard-count-branches').textContent!=='—',{timeout:30000});
 await until(()=>overview&&dashboard&&active);
 await step('Six indicators match real HTTPS data and production policy',async()=>{
  assert.equal(await page.evaluate(()=>window.__LA_PLATA_DEV__),false);assert.equal(await page.locator('.overview-metric').count(),6);
  const expected={'dashboard-count-branches':dashboard.summary.registered_branches,'dashboard-count-monitored':dashboard.summary.monitored_dvrs,'alerts-count-active':overview.summary.active_incidents,'alerts-count-branches':overview.summary.branches_affected,'alerts-count-signal':overview.summary.cameras_no_signal,'alerts-count-hdd':overview.summary.hdd_errors};
  for(const [id,value]of Object.entries(expected))assert.equal(await page.locator('#'+id).innerText(),String(value));
  assert.equal(await page.locator('#dashboard-branch-browser').getAttribute('open'),null);assert.equal(await page.locator('#alerts-verification-panel').getAttribute('open'),null);
  await page.evaluate(()=>window.scrollTo(0,0));const card=await page.locator('.overview-metrics').boundingBox();assert.ok(card.y+card.height<720);const table=await page.locator('#home-incidents-table').boundingBox();assert.ok(table.y+table.height<720);
  await page.screenshot({path:path.join(out,'panel-960.png')});fs.writeFileSync(path.join(out,'live-counts.json'),JSON.stringify({expected,summary:overview.summary},null,2));
 });
 await step('Compact table identifies branch, equipment, fault and state',async()=>{
  assert.deepEqual(await page.locator('#home-incidents-table th').allTextContents(),['Sucursal','Equipo','Falla','Estado']);
  const expected=active.incidents.filter(i=>i.lifecycle_status!=='replaced'&&i.status!=='resolved').slice(0,6);
  assert.equal(await page.locator('#home-incidents-list [data-home-incident]').count(),expected.length);
  for(const i of expected){const text=await page.locator('[data-home-incident="'+i.id+'"]').innerText();assert.ok(text.includes(String(i.branch_number).padStart(2,'0')));assert.ok(text.includes(i.device_name));assert.ok(text.includes(i.ip_address));}
  if(expected.length){await page.locator('#home-incidents-list [data-home-incident-id]').first().click();await page.waitForFunction(()=>!document.getElementById('incident-detail').hidden&&document.getElementById('incidents').getAttribute('aria-busy')==='false');assert.match(await page.locator('#incident-facts').innerText(),/Primera detección/);await page.locator('#dashboard-tab').click();await page.waitForFunction(()=>document.getElementById('dashboard').getAttribute('aria-busy')==='false');}
 });
 await step('Branch exploration preserves filters and device access',async()=>{
  await page.locator('#dashboard-branch-browser').evaluate(e=>e.open=true);await page.locator('#dashboard-branch').selectOption('8');await page.waitForFunction(()=>document.getElementById('dashboard').getAttribute('aria-busy')==='false');
  const button=page.locator('[data-dashboard-branch="8"]');assert.equal(await button.count(),1);await button.click();await page.waitForFunction(()=>!document.getElementById('dashboard-devices').hidden&&document.getElementById('dashboard').getAttribute('aria-busy')==='false');assert.match(await page.locator('#dashboard-device-list').innerText(),/DVR/);await page.locator('#dashboard-branch-browser').evaluate(e=>e.open=false);
 });
 await step('Automatic refresh remains read-only',async()=>{
  const before=polls;await page.waitForResponse(r=>r.url().endsWith('/api/incidents/overview')&&r.status()===200,{timeout:45000});await until(()=>polls>before);assert.equal(deviceTraffic,false);assert.equal(writes,0);assert.deepEqual(errors,[]);
 });
 await step('Layouts at 1280 and 480 retain data without page overflow',async()=>{
  await page.setViewportSize({width:1280,height:800});await page.evaluate(()=>window.scrollTo(0,0));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));await page.screenshot({path:path.join(out,'panel-1280.png')});
  await page.setViewportSize({width:480,height:800});await page.evaluate(()=>window.scrollTo(0,0));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));await page.screenshot({path:path.join(out,'panel-480.png'),fullPage:true});
 });
 await step('DVR03 saved recording history displays tracks 101/201/301/401 and normalized dates without diagnostics',async()=>{
  await page.setViewportSize({width:1280,height:960});await page.locator('#devices-tab').click();await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false');await page.locator('#device-branch-filter').selectOption('3');await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false');await page.locator('[data-device-id="11"]').first().click();await page.locator('#recordings-history').click();await page.waitForFunction(()=>document.getElementById('recordings-panel').getAttribute('aria-busy')==='false'&&document.querySelectorAll('#recordings-channel-list tr').length===4);const text=await page.locator('#recordings-channel-list').innerText();for(const track of [101,201,301,401])assert.ok(text.includes(String(track)));assert.match(await page.locator('#recordings-notes').innerText(),/horas locales ISAPI normalizadas a UTC/);assert.match(text,/grabación confirmada|Grabación encontrada/i);assert.equal(writes,0);await page.locator('#recordings-panel').screenshot({path:path.join(out,'dvr03-recordings.png')});
 });
 await step('Automatic clock table matches saved Ubuntu observations, thresholds and NTP without DVR writes',async()=>{
  await page.locator('#incidents-tab').click();await page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false');const clocks=overview.clock_verifications;assert.ok(Array.isArray(clocks)&&clocks.length>0);await page.waitForFunction(n=>document.querySelectorAll('[data-clock-device]').length===n,clocks.length);
  assert.ok(clocks.some(r=>r.state==='verified'&&r.server_reference?.synchronized===true));for(const r of clocks){const tr=page.locator('[data-clock-device="'+r.device_id+'"]');const text=await tr.innerText();assert.ok(text.includes(String(r.branch_number).padStart(2,'0')));assert.ok(text.includes(r.device_name));assert.ok(text.includes(r.state==='verified'?r.label:'No verificable'));assert.equal(await tr.locator('td').count(),6);}
  assert.match(await page.locator('#clock-reference-status').innerText(),/NTP/);assert.equal(writes,0);assert.equal(deviceTraffic,false);await page.locator('#clock-monitor').screenshot({path:path.join(out,'dvr-clock-monitor.png')});
 });
 await step('Naturally confirmed clock alerts and recording warning are visible without manual diagnostics',async()=>{
  const confirmed=overview.clock_verifications.filter(r=>r.state==='verified'&&['warning','critical'].includes(r.confirmed_level));assert.ok(confirmed.length>0,'Wait for the second natural 15-minute clock cycle before this verification');
  await page.locator('#incidents-type').selectOption('clock');await page.locator('#incidents-refresh').click();await page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false');const alerts=await page.locator('#incidents-list').innerText();assert.match(alerts,/Desfase horario/);assert.match(alerts,/Hora DVR:.*hora servidor:/s);assert.match(alerts,/Crítica|Media/);
  const target=confirmed[0];await page.locator('#devices-tab').click();await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false');await page.locator('#device-branch-filter').selectOption(String(target.branch_number));await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false');await page.locator('[data-device-id="'+target.device_id+'"]').first().click();await page.waitForFunction(()=>!document.getElementById('recordings-clock-warning').hidden);assert.match(await page.locator('#recordings-clock-warning').innerText(),/Desfase horario confirmado/);assert.equal(writes,0);await page.locator('#recordings-panel').screenshot({path:path.join(out,'clock-recording-warning.png')});
 });
 await step('New Paraguay date and inclusive one-hour policy is active in Ubuntu and visible in native Windows',async()=>{
  await page.locator('#incidents-tab').click();await page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false');
  const help=await page.locator('#clock-monitor .help').first().innerText();assert.match(help,/1 hora/);assert.doesNotMatch(help,/30 s|2 min/);
  const date=stamp=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Asuncion',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(stamp));
  for(const r of overview.clock_verifications){assert.equal(r.clock_policy,'paraguay-date-3600-v2');assert.equal(r.interval_seconds,900);if(r.state!=='verified')continue;const mismatch=date(r.dvr_time)!==date(r.server_time);assert.equal(r.date_mismatch,mismatch);assert.equal(r.observed_level,mismatch||Math.abs(r.difference_seconds)>3600?'critical':'normal');if(r.alert_reason)assert.ok((await page.locator('[data-clock-device="'+r.device_id+'"]').innerText()).includes(r.alert_reason==='incorrect_date'?'Fecha incorrecta en Paraguay':'Desfase mayor a 1 hora'));}
  await page.locator('#clock-monitor').screenshot({path:path.join(out,'new-clock-policy.png')});
 });
 fs.writeFileSync(path.join(out,'native-results.json'),JSON.stringify({passed:cases.length,cases,realBackend:base,productionPolicy:true,overviewPolls:polls,directDvrTraffic:deviceTraffic,diagnosticWrites:writes,javascriptErrors:errors},null,2));console.log(JSON.stringify({passed:cases.length}));
 }catch(e){console.error(e.stack);if(page)await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({message:e.message,passed:cases.length}));process.exitCode=1;}
 finally{if(browser)await browser.close().catch(()=>{});if(child&&child.exitCode===null){spawnSync('powershell.exe',['-NoProfile','-Command','(Get-Process -Id '+child.pid+').CloseMainWindow() | Out-Null'],{windowsHide:true,stdio:'ignore'});await wait(700);if(child.exitCode===null)child.kill();}}
})();
