// Offline investigation only: no network, database or application writes.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
(async()=>{
 const {JSDOM}=require(path.join(root,'desktop/node_modules/jsdom'));
 const {updateClockViews}=await import('../../frontend/js/clock-presentation.js');
 const dom=new JSDOM(fs.readFileSync(path.join(root,'frontend/index.html'),'utf8'));
 try{
  const document=dom.window.document;
  const rows=Array.from({length:63},(_,i)=>({device_id:String(i+1),branch_number:i+1,device_name:'DVR simulado',state:'verified',observed_level:'normal',confirmed_level:'normal',label:'Dentro del umbral',difference_seconds:0,clock_wall_time:'2026-12-01T09:00:00',reference_wall_time:'2026-12-01T09:00:00',checked_at:'2026-12-01T12:00:00Z',zone:{state:'verified',label:'Zona coincidente (informativa)',confirmed_level:'normal',observed_level:'normal',informational:true,configured:'UTC-03:00',expected:'UTC-03:00'}}));
  updateClockViews(document,rows);
  const count=()=>document.querySelectorAll('#clock-monitor-list [data-clock-device]').length;
  const first=count();updateClockViews(document,rows);const second=count();
  assert.equal(first,63);assert.equal(second,63);
  const filtersOutsideClock=['incidents-branch','incidents-type','incidents-status'].every(id=>!document.getElementById('clock-monitor').contains(document.getElementById(id)));
  assert(filtersOutsideClock);
  assert.equal(document.querySelectorAll('#clock-monitor-list [data-level="normal"]').length,126);
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'design/alerts-production-20261127/SOURCE-MANIFEST.json')));
  const files=['frontend/index.html','frontend/js/clock-presentation.js','frontend/js/alerts-app.js','frontend/js/incidents-app.js'];
  const source=files.map(file=>{const sha256=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');return {file,sha256,matchesProductionR5Manifest:manifest.files.find(x=>x.file===file)?.sha256===sha256};});
  const result={at:new Date().toISOString(),mode:'offline; synthetic data; no production SQL or DVR requests',normalDvrRows:first,afterSecondRefresh:second,duplicateRowsAdded:second-first,normalRowsIncluded:true,clockTableInsideIncidentHistory:document.getElementById('incidents-history-browser').contains(document.getElementById('clock-monitor')),incidentFiltersOutsideClockTable:filtersOutsideClock,source};
  fs.writeFileSync(path.join(__dirname,'REPRODUCCION.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
 }finally{dom.window.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
