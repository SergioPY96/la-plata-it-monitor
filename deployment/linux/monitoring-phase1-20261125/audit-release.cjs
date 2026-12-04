const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'../../..');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
const changed=[
 'backend/src/diagnostics/service.js','backend/src/diagnostics/authentication-cooldown.js','backend/src/diagnostics/request-trace.js','backend/src/diagnostics/clock-store.js',
 'backend/src/incidents/overview.js','backend/src/adapters/recorders/hikvision/transport.js','backend/src/monitoring/service.js','backend/src/monitoring/execution-trace.js','backend/src/monitoring/tcp-service.js',
 'backend/src/db/observability.js','backend/src/db/pool.js','backend/src/config/env.js','database/migrations/020_monitoring_execution_trace.sql',
 'backend/scripts/test-monitoring-phase1.cjs','backend/test/monitoring-phase1.integration.test.js','backend/test/database-observability.test.js'
];
const baseline=JSON.parse(fs.readFileSync(path.join(__dirname,'../near-realtime-design-20261125/CONTEXTO.json')));
const preserved=['backend/src/app.js','backend/src/incidents/evaluate.js','backend/src/diagnostics/clock.js'].map(file=>{const sha256=hash(file);assert.equal(sha256,baseline.source_hashes[file]);return {file,sha256};});
const exe='artifacts/LaPlataITMonitor-visual-20261124-r4.exe';assert.equal(hash(exe),'22cfcbb4835f0dbd235bfd2eaf4f582984c7b0eb95e317f0644a3e19ea65e8d3');preserved.push({file:exe,sha256:hash(exe)});
const summary=file=>{const b=fs.readFileSync(path.join(__dirname,file)),s=b.toString(b[0]===255&&b[1]===254?'utf16le':'utf8');return {file,tests:Number(/# tests (\d+)/.exec(s)?.[1]),passed:Number(/# pass (\d+)/.exec(s)?.[1]),failed:Number(/# fail (\d+)/.exec(s)?.[1]),skipped:Number(/# skipped (\d+)/.exec(s)?.[1])};};
const simulations=JSON.parse(fs.readFileSync(path.join(__dirname,'DIMENSIONAMIENTO-REPETIDO.json')));assert.equal(simulations.results.length,13);
const old=JSON.parse(fs.readFileSync(path.join(__dirname,'../near-realtime-design-20261125/SIMULACIONES.json')));assert.deepEqual(simulations,old);
const record={scope:'development_monitoring_engine_phase1',productionDeploymentApproved:false,productionChanged:false,intervalsChanged:false,incidentRulesChanged:false,windowsClientChanged:false,migrations:['020_monitoring_execution_trace.sql'],files:changed.map(file=>({file,sha256:hash(file)})),preserved,testResults:['BACKEND-FINAL.log','INTEGRATION-FINAL.log','DESKTOP.log','DATABASE.log'].map(summary),dimensioningScenarios:13,currentCadenceScenarios:8,nativeUbuntu24Postgres16Validated:false};
fs.writeFileSync(path.join(__dirname,'SOURCE-CHANGES.json'),JSON.stringify(record,null,2));
const names=fs.readdirSync(__dirname).filter(n=>n!=='SHA256SUMS.txt'&&fs.statSync(path.join(__dirname,n)).isFile()).sort();
fs.writeFileSync(path.join(__dirname,'SHA256SUMS.txt'),names.map(n=>crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,n))).digest('hex')+'  '+n).join('\n')+'\n');
console.log(JSON.stringify({files:changed.length,preserved:preserved.length,tests:record.testResults,productionDeploymentApproved:false}));
