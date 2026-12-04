// Inspect only Dev UI and stored-data reader API. Never export credentials or response bodies.
const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),os=require('node:os'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),{chromium}=require(path.join(root,'desktop/node_modules/playwright-core'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const log=fs.openSync(path.join(__dirname,'dev-launch.log'),'a');
 const child=spawn(process.execPath,[path.join(root,'desktop/scripts/dev-readonly.cjs'),'--no-watch'],{cwd:path.join(root,'desktop'),stdio:['ignore',log,log],windowsHide:true,detached:true,env:{...process.env,PATH:path.join(os.homedir(),'.cargo/bin')+path.delimiter+process.env.PATH,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-address=127.0.0.1 --remote-debugging-port='+port}});
 fs.closeSync(log);child.unref();fs.writeFileSync(path.join(__dirname,'DEV-PROCESS.json'),JSON.stringify({launcherPid:child.pid,debugPort:port,origin:'http://127.0.0.1:1430'},null,2));
 let browser,page;try{
  for(let i=0;i<180;i++){try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port);page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().startsWith('http://127.0.0.1:1430/'));if(page)break;}catch{}await wait(1000);}
  if(!page)throw Error('DEV_CDP_NOT_AVAILABLE');await page.waitForSelector('#development-mode',{timeout:30000});await wait(4000);
  const evidence=await page.evaluate(async()=>{
   const text=id=>document.getElementById(id)?.textContent;
   const result={origin:location.origin,development:globalThis.__LA_PLATA_DEV__===true,messages:Object.fromEntries(['reader-authorization-status','inventory-message','server-status','alerts-status','clock-attention-status','clock-reference-status'].map(id=>[id,text(id)])),clockRows:document.querySelectorAll('[data-clock-device]').length};
   try{const s=await __TAURI_INTERNALS__.invoke('reader_status');result.reader={available:s.available,identity:s.identity,read_only:s.read_only};}catch(e){result.reader={error:String(e)};}
   if(result.development&&result.reader.available){try{const data=await __TAURI_INTERNALS__.invoke('reader_get',{server:'https://10.0.111.140:9443',path:'/incidents/overview'});result.overview={received:true,read_only:data.read_only,network_requests:data.network_requests,clockFieldPresent:Object.hasOwn(data,'clock_verifications'),clockFieldIsArray:Array.isArray(data.clock_verifications),clockRows:Array.isArray(data.clock_verifications)?data.clock_verifications.length:null,keys:Object.keys(data).filter(k=>!k.includes('token'))};}catch(e){result.overview={received:false,error:String(e)};}}
   return result;
  });evidence.at=new Date().toISOString();fs.writeFileSync(path.join(__dirname,'DEV-DIAGNOSIS.json'),JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));
 }finally{if(browser)await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
