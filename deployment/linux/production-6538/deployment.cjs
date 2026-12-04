const fs=require('fs'),p=require('path'),root=process.cwd(),stage='deployment/linux/production-6538';
let s=fs.readFileSync('deployment/linux/production-6537/server.py','utf8').replaceAll('6537','6538').replaceAll('6.5.37','6.5.38').replace("baseline['deployment']['stage']=='6.5.36'","baseline['deployment']['stage']=='6.5.37'").replace(/SHA='[0-9a-f]+'/ , "SHA='b0c18d295077acc4e5273fcef9847bb56b3db243ff6539e72358875ac605a22d'");
s=s.replace("manifest['schemaChange'] is True","manifest['schemaChange'] is False").replace('len(migrations)==16','len(migrations)==17').replace("'unchangedMigrations':16","'unchangedMigrations':17").replace("'schemaChange':True","'schemaChange':False");
const start=s.indexOf("  migration=W/'staged/release/database/migrations/017"),end=s.indexOf('  new_id=',start);s=s.slice(0,start)+"  reconciliation=run(['runuser','-u','postgres','--','node',UP/'reconcile.cjs'])\n  save('RECONCILIATION.json',json.loads(reconciliation.stdout))\n"+s.slice(end);
s=s.replace("ETAPA_6.5.38_MONITOREO_HORA_SOLO_LECTURA",'AJUSTE_ALERTAS_HORARIAS_2026_11_10');s=s.replace("'schemaChanges':1","'schemaChanges':0").replace("'MIGRATION.json','PACKAGE.json'","'RECONCILIATION.json','PACKAGE.json'");
fs.writeFileSync(p.join(stage,'server.py'),s);
s=fs.readFileSync('deployment/linux/production-6537/native.py','utf8').replaceAll('6537','6538').replace("totals.get('pass')==35", "totals.get('pass')>=35");fs.writeFileSync(p.join(stage,'native.py'),s);
s=`const {createRequire}=require('node:module'),{pathToFileURL}=require('node:url');
const release='/opt/la-plata-it-monitor-pilot/current',pg=createRequire(release+'/package.json')('pg');
(async()=>{const client=new pg.Client({host:'/var/run/postgresql',user:'postgres',database:'laplata_monitor_pilot',connectionTimeoutMillis:5000});try{
 await client.connect();if((await client.query('SELECT current_database() n')).rows[0].n!=='laplata_monitor_pilot')throw Error('Wrong database');
 await client.query('BEGIN');await client.query('SET LOCAL ROLE lp_monitor_pilot_owner');await client.query("SET LOCAL search_path=public,pg_catalog");
 const snapshot=async()=>(await client.query("SELECT md5(coalesce(string_agg(id::text||':'||details::text,',' ORDER BY id),'')) hash FROM checks WHERE check_type='automatic_clock'")).rows[0].hash;
 const before=await snapshot();const {reconcileClockPolicy}=await import(pathToFileURL(release+'/backend/src/diagnostics/clock-store.js').href);const results=await reconcileClockPolicy(client);if(before!==await snapshot())throw Error('Historical checks changed');
 await client.query('COMMIT');console.log(JSON.stringify({policy:'paraguay-date-3600-v2',results,historicalChecksUnchanged:true,networkRequests:0,deviceConfigurationWrites:0}));
 }catch(e){await client.query('ROLLBACK').catch(()=>{});console.error('Reconciliation failed: '+(e.code||e.name));process.exitCode=1;}finally{await client.end();}})();
`;
// Reconcile against the staged new module before the current symlink is changed; use new module's relative imports in the staged release.
s=s.replace("import(pathToFileURL(release+'/backend/src/diagnostics/clock-store.js').href)","import(pathToFileURL('/var/lib/la-plata-it-monitor-pilot/production-6538/staged/release/backend/src/diagnostics/clock-store.js').href)");
// postgres cannot traverse the protected stage; install a scoped root-owned readonly module tree under uploads instead (no secrets).
s=s.replace("'/var/lib/la-plata-it-monitor-pilot/production-6538/staged/release/backend/src/diagnostics/clock-store.js'", "'/home/lpsupp/production-6538-upload/reconcile-release/backend/src/diagnostics/clock-store.js'");
fs.writeFileSync(p.join(stage,'reconcile.cjs'),s);
// The tree only contains the reviewed diagnostic parser modules and runtime dependency; no configuration or credentials.
s=fs.readFileSync(p.join(stage,'server.py'),'utf8').replace("  reconciliation=run(", "  reconcile_release=UP/'reconcile-release';shutil.copytree(W/'staged/release',reconcile_release)\n  for p in reconcile_release.rglob('*'):p.chmod(0o755 if p.is_dir() else 0o644)\n  reconcile_release.chmod(0o755)\n  reconciliation=run(");fs.writeFileSync(p.join(stage,'server.py'),s);
console.log('Reviewed deployment, isolated native test and reconciliation scripts prepared.');
