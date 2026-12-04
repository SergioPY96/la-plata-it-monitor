// Scope-only adaptation of the existing code-only promotion and native test harness.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const project=path.resolve(__dirname,'../../..'),previous=path.join(project,'deployment/linux/clock-five-minute-review');
const before=JSON.parse(fs.readFileSync(path.join(__dirname,'BEFORE.json'))),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const files=['backend/src/adapters/recorders/hikvision/discovery.js','backend/src/adapters/recorders/hikvision/parse.js','backend/src/adapters/recorders/hikvision/transport.js','backend/src/inventory/discovery.js'];
const patches=files.map(file=>{const old=before.files.find(r=>r.file===file);if(!old||hash(old.content)!==old.sha256)throw Error('baseline_invalid');return {file,beforeSha256:old.sha256,content:fs.readFileSync(path.join(project,file),'utf8')};});
const testNames=['discovery.test.js','discovery-streaming.test.js','discovery.integration.test.js','discovery-streaming.integration.test.js'];
const tests=Object.fromEntries(testNames.map(name=>[name,fs.readFileSync(path.join(project,'backend/test',name),'utf8')]));
let promoter=fs.readFileSync(path.join(previous,'promote.cjs'),'utf8');
promoter=promoter.replace("const FILES=['backend/src/diagnostics/clock.js','backend/src/diagnostics/clock-store.js','backend/src/diagnostics/service.js','backend/src/monitoring/service.js'];",'const FILES='+JSON.stringify(files)+';')
 .replaceAll('clock-five-minute-validation','dvr38-validation')
 .replaceAll('APPLY_CLOCK_ONLY_300_SECONDS','APPLY_DVR_STREAMING_ONLY')
 .replaceAll('ROLLBACK_CLOCK_ONLY_300_SECONDS','ROLLBACK_DVR_STREAMING_ONLY')
 .replaceAll('CLOCK_ONLY_5_MINUTES_2026_11_11','DVR_STREAMING_ONLY_2026_11_12')
 .replaceAll('ROLLBACK_CLOCK_ONLY_2026_11_11','ROLLBACK_DVR_STREAMING_ONLY_2026_11_12')
 .replace("deployment.stage!=='6.5.42'","deployment.stage!=='6.5.42-clock5'")
 .replaceAll("'6.5.42-clock5-rollback'","'6.5.42-dvr-streaming-rollback'")
 .replaceAll("'6.5.42-clock5'","'6.5.42-dvr-streaming'")
 .replace("deployment.stage!=='6.5.42-dvr-streaming'","deployment.stage!=='6.5.42-clock5'")
 .replaceAll('clockIntervalSeconds:900','clockIntervalSeconds:300')
 .replace("{clockIntervalSeconds:300});},","{clockIntervalSeconds:300,dvrStreamingFallback:true});},");
// The previous promotion still verifies unchanged 300-second clocks. Add a check
// for the new fixed GET path as well, without changing installed tools.
promoter=promoter.replace("if(exported!=='300')throw Error('clock_interval_wrong');", "if(exported!=='300')throw Error('clock_interval_wrong');const streaming=a.run('/usr/bin/node',['--input-type=module','-e',\"import{STREAMING_CHANNELS_PATH}from'file://\"+ROOT+\"/current/backend/src/adapters/recorders/hikvision/transport.js';console.log(STREAMING_CHANNELS_PATH)\"]);if(streaming!=='/ISAPI/Streaming/channels')throw Error('streaming_path_wrong');");
let native=fs.readFileSync(path.join(previous,'native-tests.py'),'utf8');
native=native.replace("['backend/src/diagnostics/clock.js','backend/src/diagnostics/clock-store.js','backend/src/diagnostics/service.js','backend/src/monitoring/service.js']",JSON.stringify(files))
 .replaceAll('clock5-native-','dvr38-native-').replaceAll('laplata-clock5-test-','laplata-dvr38-test-')
 .replace("['clock.test.js','clock.integration.test.js','clock-five-minute.integration.test.js']",JSON.stringify(testNames))
 .replace("'TEST_REPLACEMENT_E2E':'1'","'TEST_REPLACEMENT_E2E':'1','TEST_DIAGNOSTICS_POSTGRES':'1'")
 .replaceAll('clock-five-minute-validation','dvr38-validation');
const data={patches,tests};
for(const [name,value] of [['PATCH.json',JSON.stringify(patches,null,2)+'\n'],['NATIVE-BUNDLE.json',JSON.stringify(data)+'\n'],['promote.cjs',promoter],['native-tests.py',native]])fs.writeFileSync(path.join(__dirname,name),value);
const manifest={stage:'6.5.42-dvr-streaming',baseStage:before.deployment.stage,baseDeploymentId:before.deployment.id,schemaVersion:19,schemaHash:before.deployment.schemaHash,toolingHash:before.deployment.toolingHash,migrations:[],sourceFiles:patches.map(r=>({file:r.file,beforeSha256:r.beforeSha256,sha256:hash(r.content)})),support:['PATCH.json','NATIVE-BUNDLE.json','promote.cjs','native-tests.py'].map(file=>({file,sha256:hash(fs.readFileSync(path.join(__dirname,file)))}))};
fs.writeFileSync(path.join(__dirname,'MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify(manifest));
