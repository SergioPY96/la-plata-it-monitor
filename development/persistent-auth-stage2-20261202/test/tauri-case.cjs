const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),https=require('node:https'),net=require('node:net'),cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require('../../../desktop/node_modules/playwright-core');const {Pool}=require('../../../node_modules/pg');
const stage=path.resolve(__dirname,'..'),root=path.resolve(stage,'../..');
const freePort=()=>new Promise((resolve,reject)=>{const s=net.createServer();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
module.exports.run=async({pool,dir,encoded,password,sub})=>{
 const express=(await import('express')).default,{createAuthService}=await import('../../persistent-auth-20261202/backend/service.js'),{createPersistentAuthRouter}=await import('../../persistent-auth-20261202/backend/router.js'),{storedDataPermission}=await import('../../persistent-auth-20261202/backend/permissions.js');
 await pool.query(fs.readFileSync(path.join(stage,'permissions.sql'),'utf8'));
 const connect=user=>new Pool({host:'127.0.0.1',port:Number(process.env.AUTH_LAB_PORT),user,database:'laplata_auth_lab',max:2,connectionTimeoutMillis:1000});
 const runtime=connect('authlab_runtime'),reader=connect('authlab_reader');runtime.on('error',()=>{});reader.on('error',()=>{});
 let child,browser,api;const ca=fs.readFileSync(path.join(dir,'tls-cert.pem')),hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
 try{
  await sub('SQL roles: reader cannot access credentials/write and runtime cannot bypass the authenticated function',async()=>{
   for(const p of [runtime,reader]){const identity=(await p.query('SELECT current_user r,rolsuper FROM pg_roles WHERE rolname=current_user')).rows[0];assert.equal(identity.rolsuper,false);}
   assert.equal((await reader.query('SELECT * FROM lab_monitor.stored_summary')).rowCount,2);
   await assert.rejects(reader.query('SELECT password_hash FROM monitor_auth.accounts'),e=>e.code==='42501');
   await assert.rejects(reader.query("UPDATE lab_monitor.equipment SET label='forbidden'"),e=>e.code==='42501');
   await assert.rejects(runtime.query("UPDATE lab_monitor.equipment SET label='forbidden'"),e=>e.code==='42501');
   await assert.rejects(runtime.query("SELECT lab_monitor.update_label($1,1,'forbidden')",['lpview_'+'A'.repeat(43)]),e=>e.code==='28000');
  });
  const serverPort=await freePort(),server='https://127.0.0.1:'+serverPort;
  const auth=createAuthService({pool:runtime,serverId:server,wrappingKey:Buffer.from(process.env.AUTH_LAB_WRAP_KEY,'hex'),dummyPasswordHash:encoded});
  await sub('SQL function independently rejects viewer, revoked administrator and reader-role calls',async()=>{
   const client_id=crypto.randomUUID(),admin=await auth.login({username:'support.it',password,client_id}),view=await auth.viewer(client_id);
   await assert.rejects(reader.query('SELECT lab_monitor.update_label($1,1,$2)',[admin.access_token,'forbidden']),e=>e.code==='42501');
   await assert.rejects(runtime.query('SELECT lab_monitor.update_label($1,1,$2)',[view.access_token,'forbidden']),e=>e.code==='28000');
   const before=(await reader.query('SELECT revision FROM lab_monitor.stored_summary WHERE id=1')).rows[0].revision;
   await runtime.query('SELECT lab_monitor.update_label($1,1,$2)',[admin.access_token,'SQL authorization confirmed']);
   assert.equal((await reader.query('SELECT revision FROM lab_monitor.stored_summary WHERE id=1')).rows[0].revision,before+1);
   await auth.logout({refresh_token:admin.refresh_token,client_id});
   await assert.rejects(runtime.query('SELECT lab_monitor.update_label($1,1,$2)',[admin.access_token,'forbidden']),e=>e.code==='28000');
  });
  const trustedClient=req=>req.socket.remoteAddress==='127.0.0.1'?{mode:'production'}:null,app=express();
  app.use('/api/auth',createPersistentAuthRouter({service:auth,pool:runtime,trustedClient}));
  app.get('/api/dashboard',storedDataPermission(auth,{trustedClient}),async(_req,res)=>res.json({laboratory:true,stored:true,device_requests:0,equipment:(await reader.query('SELECT * FROM lab_monitor.stored_summary ORDER BY id')).rows}));
  app.post('/api/devices',storedDataPermission(auth,{write:true,trustedClient}),async(req,res)=>{try{const bearer=req.get('Authorization').slice(7);const r=await runtime.query('SELECT lab_monitor.update_label($1,1,$2) revision',[bearer,'DVR simulado · permiso validado']);res.json({synthetic:true,revision:r.rows[0].revision});}catch{res.status(403).json({category:'SQL_PERMISSION_REJECTED'});}});
  api=https.createServer({key:fs.readFileSync(path.join(dir,'tls-key.pem')),cert:ca},app);await new Promise(r=>api.listen(serverPort,'127.0.0.1',r));
  await pool.query('INSERT INTO monitor_auth.accounts(username,password_hash) VALUES($1,$2)',['tauri.it',encoded]);
  const recovery='lprecovery_'+crypto.randomBytes(32).toString('base64url');await pool.query('INSERT INTO monitor_auth.recovery(token_hash,username) VALUES($1,$2)',[crypto.createHash('sha256').update(recovery).digest('hex'),'tauri.it']);
  const profile='lab-'+crypto.randomUUID(),runtimeFile=path.join(dir,'tauri-runtime.json');
  const vaultExe=process.env.AUTH_LAB_VAULT_EXE;fs.writeFileSync(runtimeFile,JSON.stringify({server,caFile:path.join(dir,'tls-cert.pem'),caSha256:hash(path.join(dir,'tls-cert.pem')),vaultExe,vaultSha256:hash(vaultExe),clientId:crypto.randomUUID(),profile}));
  const exe=path.join(root,'desktop/src-tauri/target/debug/laplata-auth-tauri-lab.exe');assert.ok(fs.existsSync(exe),'build isolated Tauri lab first');
  const captures=path.join(stage,'captures');fs.mkdirSync(captures,{recursive:true});
  async function open(){const debug=await freePort(),webview=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-auth-webview-'));child=cp.spawn(exe,[],{cwd:stage,windowsHide:true,stdio:'ignore',env:{...process.env,AUTH_LAB_NODE:process.execPath,AUTH_LAB_HOST:path.join(stage,'host.cjs'),AUTH_LAB_RUNTIME:runtimeFile,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+debug,WEBVIEW2_USER_DATA_FOLDER:webview}});
   for(let i=0;i<120;i++){try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+debug);break;}catch{await new Promise(r=>setTimeout(r,250));}}assert.ok(browser,'Tauri WebView unavailable');let page;for(let i=0;i<80;i++){page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('tauri.localhost'));if(page)break;await new Promise(r=>setTimeout(r,100));}assert.ok(page);await page.waitForSelector('#login');return page;}
  async function close(){if(browser){const page=browser.contexts().flatMap(c=>c.pages())[0];if(page)await page.evaluate(()=>window.close()).catch(()=>{});await browser.close().catch(()=>{});browser=null;}if(child){const current=child;await new Promise(resolve=>{if(current.exitCode!==null)return resolve();const timer=setTimeout(()=>current.kill(),1500);current.once('exit',()=>{clearTimeout(timer);resolve();});});child=null;}}
  await sub('real Tauri: visual-only startup, login, close/reopen auto login, SQL write, logout and protected recovery',async()=>{
   let page=await open();await page.waitForFunction(()=>document.querySelector('#viewer-status').textContent.includes('HTTPS'));await page.waitForFunction(()=>document.querySelector('#admin-status').textContent.includes('Modo visualización'));await page.locator('#refresh').click();await page.locator('#refresh').click();const cid=JSON.parse(fs.readFileSync(runtimeFile)).clientId;assert.equal((await pool.query("SELECT count(*)::int n FROM monitor_auth.sessions WHERE client_id=$1 AND kind='viewer'",[cid])).rows[0].n,1);await page.screenshot({path:path.join(captures,'01-visualizacion.png')});
   await page.locator('#username').fill('tauri.it');await page.locator('#password').fill(password);await page.locator('#login button').click();await page.waitForFunction(()=>document.querySelector('#admin-status').textContent.includes('autenticada'));assert.equal(await page.locator('#password').inputValue(),'');
   const before=(await pool.query('SELECT revision FROM lab_monitor.equipment WHERE id=1')).rows[0].revision;await page.locator('#test-write').click();await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('Permiso administrativo validado'));assert.equal((await pool.query('SELECT revision FROM lab_monitor.equipment WHERE id=1')).rows[0].revision,before+1);
   await close();page=await open();await page.waitForFunction(()=>document.querySelector('#admin-status').textContent.includes('autenticada'));assert.equal(await page.locator('#login').isVisible(),false);assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('lprefresh_')),false);assert.equal((await page.evaluate(()=>window.__TAURI_INTERNALS__.invoke('auth_lab',{action:'refresh_access'}))).authenticated,true);await page.screenshot({path:path.join(captures,'02-sesion-recuperada.png')});
   const safe=await page.evaluate(async()=>window.__TAURI_INTERNALS__.invoke('auth_lab',{action:'status'}));assert.deepEqual(Object.keys(safe),['authenticated']);await assert.rejects(page.evaluate(()=>window.__TAURI_INTERNALS__.invoke('auth_lab',{action:'raw_http',body:{}})));
   await page.locator('#logout').click();await page.waitForFunction(()=>document.querySelector('#admin-status').textContent.includes('Modo visualización'));await close();page=await open();await page.waitForFunction(()=>document.querySelector('#admin-status').textContent.includes('Modo visualización'));
   await page.locator('#recovery summary').click();await page.locator('#recovery-user').fill('tauri.it');await page.locator('#recovery-code').fill(recovery);const newer='Recovered fictitious Tauri password 2026!';await page.locator('#new-password').fill(newer);await page.locator('#recover button').click();await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('Contraseña restablecida'));await page.locator('#username').fill('tauri.it');await page.locator('#password').fill(newer);await page.locator('#login button').click();await page.waitForFunction(()=>document.querySelector('#admin-status').textContent.includes('autenticada'));await page.screenshot({path:path.join(captures,'03-recuperacion.png')});await page.locator('#logout').click();await page.waitForFunction(()=>document.querySelector('#admin-status').textContent.includes('Modo visualización'));await close();
  });
 }finally{if(browser)await browser.close().catch(()=>{});if(child)child.kill();if(api)await new Promise(r=>api.close(r));await runtime.end();await reader.end();}
};
