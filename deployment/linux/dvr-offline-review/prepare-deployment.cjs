const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),previous=path.join(root,'deployment/linux/dvr-connection-review'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const before=JSON.parse(fs.readFileSync(path.join(__dirname,'BEFORE.json'))),files=['backend/src/dashboard/service.js'];
const patches=files.map(file=>{const row=before.files.find(r=>r.file===file);if(!row||hash(row.content)!==row.sha256)throw Error('baseline_invalid');return {file,beforeSha256:row.sha256,content:fs.readFileSync(path.join(root,file),'utf8')};});
const names=['discovery.test.js','discovery-streaming.test.js','discovery.integration.test.js','discovery-streaming.integration.test.js','discovery-communication.test.js','dvr-offline.test.js','dvr-offline.integration.test.js','dashboard.test.js','dashboard.integration.test.js','incidents.integration.test.js'];
let promoter=fs.readFileSync(path.join(previous,'promote.cjs'),'utf8').replace(/^const FILES=.*;$/m,'const FILES='+JSON.stringify(files)+';')
 .replace('patch.length!==3','patch.length!==1').replace('size!==3','size!==1')
 .replaceAll('dvr-connection-validation','dvr-offline-validation')
 .replaceAll('APPLY_DVR_CONNECTION_MESSAGES','APPLY_DVR_OFFLINE_PRESENTATION')
 .replaceAll('ROLLBACK_DVR_CONNECTION_MESSAGES','ROLLBACK_DVR_OFFLINE_PRESENTATION')
 .replaceAll('DVR_CONNECTION_MESSAGES_2026_11_12','DVR_OFFLINE_PRESENTATION_2026_11_12')
 .replaceAll("'6.5.42-dvr-messages'","'6.5.42-dvr-offline'")
 .replace("deployment.stage!=='6.5.42-dvr-streaming'","deployment.stage!=='6.5.42-dvr-messages'")
 .replaceAll('6.5.42-dvr-messages-rollback','6.5.42-dvr-offline-rollback')
 .replace('dvrConnectionMessages:true','dvrConnectionMessages:true,dvrOfflinePresentation:true');
let native=fs.readFileSync(path.join(previous,'native-tests.py'),'utf8').replace(/need\(row\['file'\] in \[[^\n]+\],'patch_out_of_scope'\)/,'need(row[\'file\'] in '+JSON.stringify(files)+",'patch_out_of_scope')")
 .replace(/need\(name in \[[^\n]+\],'test_out_of_scope'\)/,'need(name in '+JSON.stringify(names)+",'test_out_of_scope')")
 .replaceAll('dvr-connection-native-','dvr-offline-native-').replaceAll('laplata-dvr-connection-test-','laplata-dvr-offline-test-').replaceAll('dvr-connection-validation','dvr-offline-validation');
const bundle={patches,tests:Object.fromEntries(names.map(name=>[name,fs.readFileSync(path.join(root,'backend/test',name),'utf8')]))};
for(const [name,value] of [['PATCH.json',JSON.stringify(patches,null,2)+'\n'],['NATIVE-BUNDLE.json',JSON.stringify(bundle)+'\n'],['promote.cjs',promoter],['native-tests.py',native]])fs.writeFileSync(path.join(__dirname,name),value);
const manifest={stage:'6.5.42-dvr-offline',base:before.deployment,migrations:[],incidentEngineChanged:false,sourceFiles:patches.map(r=>({file:r.file,beforeSha256:r.beforeSha256,sha256:hash(r.content)})),windowsFiles:['frontend/js/alerts-app.js','frontend/js/incidents-app.js','frontend/js/dashboard-app.js'].map(file=>({file,sha256:hash(fs.readFileSync(path.join(root,file)))})),support:['PATCH.json','NATIVE-BUNDLE.json','promote.cjs','native-tests.py'].map(file=>({file,sha256:hash(fs.readFileSync(path.join(__dirname,file)))}))};fs.writeFileSync(path.join(__dirname,'MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify({prepared:true,backendFiles:patches.length,tests:names.length}));
