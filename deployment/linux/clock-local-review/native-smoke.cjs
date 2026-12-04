const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net'),assert=require('node:assert/strict'),{spawn,spawnSync}=require('node:child_process');
const {chromium}=require('../../../desktop/node_modules/playwright-core');
const root=path.resolve(__dirname,'../../..');let child,browser,page,phase='start';const errors=[],writes=[],direct=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){const deadline=Date.now()+45000;while(Date.now()<deadline){if(await fn())return;await sleep(100);}throw Error('Native smoke deadline');}
(async()=>{try{
 const portServer=net.createServer();await new Promise(r=>portServer.listen(0,'127.0.0.1',r));const port=portServer.address().port;await new Promise(r=>portServer.close(r));
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-clock-smoke-'));
 child=spawn(path.join(root,'artifacts/LaPlataITMonitor-clock-local-r1.exe'),[],{stdio:'ignore',windowsHide:true,env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:profile,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-address=127.0.0.1 --remote-debugging-port='+port}});
 await until(async()=>{try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:1000});return true;}catch{return false;}});
 await until(()=>{page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url()!=='about:blank');return !!page;});
 assert.ok(new URL(page.url()).hostname==='tauri.localhost','Production frontend must be embedded, never a file directory');
 page.on('pageerror',()=>errors.push('javascript_error'));page.on('request',r=>{const u=new URL(r.url());if(u.hostname.startsWith('172.168.'))direct.push(r.method());if(u.hostname==='10.0.111.140'&&!['GET','OPTIONS'].includes(r.method())&&!u.pathname.startsWith('/api/admin/authorizations')&&u.pathname!=='/api/admin/sessions')writes.push(r.method()+' '+u.pathname);});
 phase='embedded_frontend';console.log('PHASE='+phase);assert.equal(await page.evaluate(()=>globalThis.__LA_PLATA_DEV__),false);assert.equal(await page.locator('#global-interval-panel').count(),0);
 await page.locator('#server-settings').evaluate(e=>e.open=true);await page.locator('#backend-url').fill('https://10.0.111.140:9443');await page.locator('#server-form button[type=submit]').evaluate(e=>e.click());await page.locator('#server-settings').evaluate(e=>e.open=false);
 phase='connection';console.log('PHASE='+phase);
 await until(()=>page.locator('#server-status').getAttribute('data-state').then(s=>s==='connected'));
 phase='devices';console.log('PHASE='+phase);await page.locator('#devices-tab').evaluate(e=>e.click());assert.equal(await page.locator('#devices').isVisible(),true);await until(()=>page.locator('#inventory-native-status').textContent().then(s=>/autorizad/i.test(s)));
 phase='old_backend_notice';console.log('PHASE='+phase);
 assert.ok((await page.locator('#clock-monitor').textContent()).includes('15 minutos'));await until(()=>page.locator('#dvr-inventory-registered').textContent().then(s=>/^\d+$/.test(s)));
 assert.equal(await page.locator('#inventory-token').inputValue(),'');assert.ok(Number(await page.locator('#dvr-inventory-registered').textContent())>0);
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(direct,[]);
 await page.screenshot({path:path.join(__dirname,'native-smoke.png'),fullPage:true});
 const result={at:new Date().toISOString(),native:true,executableSha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'artifacts/LaPlataITMonitor-clock-local-r1.exe'))).digest('hex'),embeddedFrontend:true,productionPolicy:true,centralHttpsConnected:true,authorizationRestored:true,clockCaptionVerified:true,unexpectedWrites:0,directDvrRequests:0,javascriptErrors:0,profileRetained:profile};fs.writeFileSync(path.join(__dirname,'NATIVE-SMOKE.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(error){if(page){await page.screenshot({path:path.join(__dirname,'native-smoke-failure.png'),fullPage:true}).catch(()=>{});console.error(JSON.stringify({phase,reason:error.message,state:await page.evaluate(()=>({server:document.querySelector('#server-status')?.dataset.state,native:document.querySelector('#inventory-native-status')?.textContent,inventory:document.querySelector('#dvr-inventory-message')?.textContent,devicesVisible:!document.querySelector('#devices')?.hidden})).catch(()=>null)}));}else console.error(JSON.stringify({phase,reason:error.message}));process.exitCode=1;}
 finally{await browser?.close().catch(()=>{});if(child&&child.exitCode===null){spawnSync('powershell.exe',['-NoProfile','-Command','(Get-Process -Id '+child.pid+').CloseMainWindow() | Out-Null'],{stdio:'ignore',windowsHide:true});await sleep(1000);if(child.exitCode===null)child.kill();}}
})();
