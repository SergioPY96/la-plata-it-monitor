const assert=require('assert/strict'),path=require('path'),{pathToFileURL}=require('url');
module.exports=async({page,until,snapshots,state,mode})=>{
 const {categorizedIncidents}=await import(pathToFileURL(path.resolve(__dirname,'../../frontend/js/incident-cards.js')).href);
 const {classifySignalIncident}=await import(pathToFileURL(path.resolve(__dirname,'../../frontend/js/signal-evidence.js')).href);
 const ready=async()=>await page.locator('#incidents').getAttribute('aria-busy')==='false';
 await until(ready);await page.locator('[data-alert-category=signal]').click();
 await page.locator('#alerts-filter-branch').selectOption('');await page.locator('#alerts-filter-state').selectOption('active');await page.locator('#alerts-filter-evidence').selectOption('');
 await until(async()=>/^\d+$/.test(await page.locator('#signal-confirmed-count').textContent()));
 assert.equal(await page.locator('#alerts-active-workspace h3').textContent(),'Incidencias abiertas');
 const rows=categorizedIncidents(state.activeRows).find(g=>g.id==='signal').incidents;
 const bulk=snapshots['/api/inventory/dvr-overview'],devices=new Map(bulk.branches.flatMap(b=>b.devices).map(d=>[String(d.id),d]));
 const counts={confirmed:0,pending:0},pendingIds=[];
 for(const row of rows){const d=devices.get(String(row.device_id)),data=snapshots['/api/devices/'+row.device_id+'/diagnostic-overview'];assert.ok(data,'Missing real saved evidence');assert.equal(data.read_only,true);assert.equal(data.network_requests,0);
  const observed=classifySignalIncident(row,{active:d.lifecycle_status==='active'&&d.monitoring.effective===true,jobFailed:d.observation.job_failed===true,data,receivedAt:0},{now:()=>0});
  const dom=page.locator('[data-alert-incident="'+row.id+'"]');assert.equal(await dom.getAttribute('data-signal-evidence'),observed.group);counts[observed.group]++;if(observed.group==='pending')pendingIds.push(String(row.id));
 }
 assert.equal(await page.locator('#signal-confirmed-count').textContent(),String(counts.confirmed));assert.equal(await page.locator('#signal-pending-count').textContent(),String(counts.pending));
 assert.equal(await page.locator('[data-alert-incident]').count(),rows.length);
 async function count(expected){assert.equal(await page.locator('#alerts-active-count').textContent(),expected+' mostradas de '+rows.length+' incidencias de c\u00e1maras abiertas');assert.equal(await page.locator('[data-alert-incident]').count(),expected);}
 await count(rows.length);await page.locator('[data-signal-filter=confirmed]').click();await count(counts.confirmed);
 assert.equal(await page.locator('[data-alert-incident][data-signal-evidence=pending]').count(),0);
 await page.locator('[data-signal-filter=pending]').click();await count(counts.pending);
 assert.equal(await page.locator('[data-alert-incident][data-signal-evidence=confirmed]').count(),0);
 const branch07=rows.filter(r=>Number(r.branch_number)===7);assert.ok(branch07.length);await page.locator('#alerts-filter-branch').selectOption('7');await count(branch07.length);assert.ok(branch07.every(r=>pendingIds.includes(String(r.id))));
 await page.screenshot({path:__dirname+'/captures/'+mode+'-branch07-pending.png',fullPage:true});
 await page.locator('#alerts-filter-branch').selectOption('');await page.locator('[data-signal-filter=confirmed]').click();
 const layouts=[];for(const width of [1366,960,480]){await page.setViewportSize({width,height:960});await page.locator('#alerts-active-workspace').evaluate(e=>e.scrollIntoView({block:'start'}));await page.screenshot({path:__dirname+'/captures/'+mode+'-r5-'+width+'.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);layouts.push(width);}
 await(await page.context().newCDPSession(page)).send('Emulation.clearDeviceMetricsOverride');
 return {validated:true,counts,total:rows.length,originalIncidentIds:rows.map(r=>String(r.id)),pendingIds,branch07Pending:branch07.length,serverSavedEvidenceCompared:true,layouts};
};
