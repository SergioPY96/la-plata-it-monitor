const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'../..');
const {chromium}=require(path.join(root,'desktop/node_modules/playwright-core'));
(async()=>{
 const {debugPort}=JSON.parse(fs.readFileSync(path.join(__dirname,'DEV-PROCESS.json'))),browser=await chromium.connectOverCDP('http://127.0.0.1:'+debugPort);
 try{
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().startsWith('http://127.0.0.1:1430/'));if(!page)throw Error('No Dev page');
  await page.reload();await page.waitForSelector('#development-mode');await page.waitForTimeout(4000);await page.locator('#incidents-tab').click();await page.waitForTimeout(1000);
  const result=await page.evaluate(()=>({development:__LA_PLATA_DEV__===true,origin:location.origin,heading:document.getElementById('clock-attention-title').textContent,clockMessage:document.getElementById('clock-attention-status').textContent,clockTableMessage:document.getElementById('clock-monitor-list').textContent,inventoryMessage:document.getElementById('inventory-message').textContent,readerMessage:document.getElementById('reader-authorization-status').textContent,serverMessage:document.getElementById('server-status').textContent,clockRows:document.querySelectorAll('[data-clock-device]').length,historyHasClockTable:document.getElementById('incidents-history-browser').contains(document.getElementById('clock-monitor'))}));
  if(!result.development||!result.heading.includes('atención')||!result.clockMessage.includes('restringida'))throw Error('Unexpected Dev validation state');
  await page.locator('#clock-attention').screenshot({path:path.join(__dirname,'DEV-AUTORIZACION-RESTRINGIDA.png')});
  result.at=new Date().toISOString();fs.writeFileSync(path.join(__dirname,'DEV-VERIFY.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
