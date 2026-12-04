const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),previous=path.join(root,'deployment/linux/dvr38-review'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const before=JSON.parse(fs.readFileSync(path.join(__dirname,'BEFORE.json')));
const files=['backend/src/adapters/recorders/hikvision/discovery.js','backend/src/adapters/recorders/hikvision/transport.js','backend/src/routes/discovery.js'];
const patches=files.map(file=>{const row=before.files.find(r=>r.file===file);if(!row||hash(row.content)!==row.sha256)throw Error('baseline_invalid');return {file,beforeSha256:row.sha256,content:fs.readFileSync(path.join(root,file),'utf8')};});
const names=['discovery.test.js','discovery-streaming.test.js','discovery.integration.test.js','discovery-streaming.integration.test.js','discovery-communication.test.js'];
let promoter=fs.readFileSync(path.join(previous,'promote.cjs'),'utf8').replace(/^const FILES=.*;$/m,'const FILES='+JSON.stringify(files)+';')
 .replace('patch.length!==4','patch.length!==3').replace('size!==4','size!==3')
 .replaceAll('dvr38-validation','dvr-connection-validation')
 .replaceAll('APPLY_DVR_STREAMING_ONLY','APPLY_DVR_CONNECTION_MESSAGES')
 .replaceAll('ROLLBACK_DVR_STREAMING_ONLY','ROLLBACK_DVR_CONNECTION_MESSAGES')
 .replaceAll('DVR_STREAMING_ONLY_2026_11_12','DVR_CONNECTION_MESSAGES_2026_11_12')
 .replaceAll("'6.5.42-dvr-streaming'","'6.5.42-dvr-messages'")
 .replace("deployment.stage!=='6.5.42-clock5'","deployment.stage!=='6.5.42-dvr-streaming'")
 .replaceAll('6.5.42-dvr-streaming-rollback','6.5.42-dvr-messages-rollback')
 .replace('dvrStreamingFallback:true','dvrStreamingFallback:true,dvrConnectionMessages:true');
promoter=promoter.replace("if(streaming!=='/ISAPI/Streaming/channels')throw Error('streaming_path_wrong');", "if(streaming!=='/ISAPI/Streaming/channels')throw Error('streaming_path_wrong');const serializer=a.run('/usr/bin/node',['--input-type=module','-e',\"import{detectionDiagnostic}from'file://\"+ROOT+\"/current/backend/src/routes/discovery.js';console.log(typeof detectionDiagnostic)\"]);if(serializer!=='function')throw Error('diagnostic_serializer_missing');");
let native=fs.readFileSync(path.join(previous,'native-tests.py'),'utf8').replace(/need\(row\['file'\] in \[[^\n]+\],'patch_out_of_scope'\)/,'need(row[\'file\'] in '+JSON.stringify(files)+",'patch_out_of_scope')")
 .replace(/need\(name in \[[^\n]+\],'test_out_of_scope'\)/,'need(name in '+JSON.stringify(names)+",'test_out_of_scope')")
 .replaceAll('dvr38-native-','dvr-connection-native-').replaceAll('laplata-dvr38-test-','laplata-dvr-connection-test-').replaceAll('dvr38-validation','dvr-connection-validation');
const bundle={patches,tests:Object.fromEntries(names.map(name=>[name,fs.readFileSync(path.join(root,'backend/test',name),'utf8')]))};
for(const [name,value] of [['PATCH.json',JSON.stringify(patches,null,2)+'\n'],['NATIVE-BUNDLE.json',JSON.stringify(bundle)+'\n'],['promote.cjs',promoter],['native-tests.py',native]])fs.writeFileSync(path.join(__dirname,name),value);
const manifest={stage:'6.5.42-dvr-messages',base:before.deployment,migrations:[],sourceFiles:patches.map(r=>({file:r.file,beforeSha256:r.beforeSha256,sha256:hash(r.content)})),windowsFiles:['frontend/js/discovery-app.js','frontend/js/inventory-api.js'].map(file=>({file,sha256:hash(fs.readFileSync(path.join(root,file)))})),support:['PATCH.json','NATIVE-BUNDLE.json','promote.cjs','native-tests.py'].map(file=>({file,sha256:hash(fs.readFileSync(path.join(__dirname,file)))}))};fs.writeFileSync(path.join(__dirname,'MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify({prepared:true,backendFiles:patches.length,tests:names.length}));
