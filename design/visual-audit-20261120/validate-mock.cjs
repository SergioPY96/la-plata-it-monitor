const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict'),crypto=require('crypto');
const root=path.resolve(__dirname,'../..'),{chromium}=require(path.join(root,'desktop/node_modules/playwright-core'));
async function main(){
 const output=path.join(__dirname,'propuesta');fs.mkdirSync(output,{recursive:true});
 const allowed=new Set(['MAQUETA.html','maqueta.js','maqueta.css','logo.svg']);
 const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.slice(1);if(!allowed.has(name))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':'text/html'}).end(fs.readFileSync(path.join(__dirname,name)));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const edge=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
 let browser;const checks=[],errors=[],outside=[],sizes=[];
 try{
 browser=await chromium.launch({executablePath:edge,headless:true,args:['--disable-background-networking','--disable-sync','--disable-component-update']});
 const context=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});
 await context.route('**/*',r=>{if(new URL(r.request().url()).origin===origin&&r.request().method()==='GET')return r.continue();outside.push(r.request().url());return r.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/MAQUETA.html');
 for(const [view,name] of [['dashboard','panel'],['branches','sucursales'],['alerts','alertas'],['devices','dispositivos'],['history','historial'],['settings','configuracion']]){await page.locator('nav [data-view="'+view+'"]').click();await page.screenshot({path:path.join(output,name+'-1366.png'),fullPage:true});checks.push('Pantalla '+view);}
 await page.locator('nav [data-view="alerts"]').click();await page.locator('[data-category="signal"]').click();await page.locator('#alert-branch').selectOption('17');
 await page.locator('button[data-channel="2"]').first().click();assert.match(await page.locator('#device-title').textContent(),/17/);assert.match(await page.locator('#device-body .row-highlight').textContent(),/Canal 02/);
 await page.screenshot({path:path.join(output,'detalle-canal-1366.png'),fullPage:true});await page.keyboard.press('Escape');assert.equal(await page.locator('#device-dialog').evaluate(e=>e.open),false);checks.push('Alerta → DVR/canal y cierre con Escape');
 await page.locator('#refresh').click();assert.equal(await page.locator('#alert-branch').inputValue(),'17');assert.equal(await page.locator('[data-category="signal"]').getAttribute('aria-pressed'),'true');checks.push('Filtros conservados al simular actualización');
 const count=await page.locator('#content tbody tr').count();await page.locator('#demo-mode').selectOption('offline');assert.equal(await page.locator('#content tbody tr').count(),count);assert.match(await page.locator('#stale-message').textContent(),/desactualizada/);checks.push('Desconexión conserva resultados y explica antigüedad');await page.locator('#demo-mode').selectOption('ready');
 await page.locator('nav [data-view="devices"]').click();await page.locator('#device-presence').selectOption('pending');assert.equal(await page.locator('#content tbody tr').count(),3);checks.push('Pendientes diferenciados de equipos sin comunicación');
 for(const width of [1366,960,480]){await page.setViewportSize({width,height:800});for(const view of ['dashboard','branches','alerts','devices','history','settings']){await page.locator('nav [data-view="'+view+'"]').click();const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false,view+' '+width);sizes.push({view,width,pageOverflow:overflow});}await page.locator('nav [data-view="dashboard"]').click();await page.screenshot({path:path.join(output,'panel-'+width+'.png'),fullPage:true});}
 checks.push('18 combinaciones de pantalla/resolución sin desbordamiento horizontal global');assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 const baseline=JSON.parse(fs.readFileSync(path.join(__dirname,'FUENTES-SHA256.json'),'utf8'));const changed=Object.entries(baseline).filter(([name,hash])=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex')!==hash).map(([name])=>name);assert.deepEqual(changed,[]);checks.push(Object.keys(baseline).length+' archivos fuente originales sin modificaciones');
 const result={checkedAt:new Date().toISOString(),browser:await browser.version(),checks,sizes,errors,externalRequests:outside,sourceFilesChanged:changed,nativeTauriTest:false,productionAccess:false};fs.writeFileSync(path.join(__dirname,'VALIDACION.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
