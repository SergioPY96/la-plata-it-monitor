const fs=require('fs'),path=require('path'),crypto=require('crypto'),zlib=require('zlib');
const root=path.resolve(__dirname,'../../..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const before={
 'backend/src/adapters/recorders/hikvision/parse.js':'c5c2129d9b9bc53288cc73abedf5a884c7d9b6003cc61effa0180fb72f55df35',
 'backend/src/adapters/recorders/hikvision/index.js':'e2997301bd937a663561c541627b7a643bf8142d85cc22457d17d36371f79991',
 'backend/src/diagnostics/service.js':'d22ba7f4745f4d4b24aa884e7e8debba14b370ba395582e192f3e34abae5f37a',
 'backend/src/diagnostics/channel-list-pilot.js':null
};
const tests=['chan-status-list-experimental.test.js','channel-list-pilot.test.js','channel-evidence-profile.test.cjs','channel-pal-lite.test.js','isapi-cache.integration.test.js','incidents.integration.test.js','diagnostics.integration.test.js','hikvision.test.js','isapi-cache.test.js'];
const support=['backend/test/fixtures/service-test-cert.pem','backend/test/fixtures/service-test-key.pem','deployment/linux/channel-metadata-audit/20261119/EVIDENCIA.json','deployment/linux/channel-evidence-collection/protected-target-policy.cjs','deployment/linux/channel-evidence-collection/FINAL-ANONYMIZED.json','deployment/linux/channel-evidence-collection/SHA256-ANALISIS.json'];
const bundle={patches:Object.entries(before).map(([file,beforeSha256])=>({file,beforeSha256,content:read(file)})),tests:Object.fromEntries(tests.map(n=>[n,read('backend/test/'+n)])),support:Object.fromEntries(support.map(f=>[f,read(f)]))};
let native=read('deployment/linux/channel-evidence-collection/native-tests.py').replaceAll('channel-evidence-native-','channel-list-pilot-native-').replaceAll('laplata-channel-evidence-test-','laplata-channel-list-pilot-test-').replace("out=ROOT/'channel-evidence-validation'","out=ROOT/'channel-list-pilot-validation'").replace("base.name=='channel-evidence-native-'+tag","base.name=='channel-list-pilot-native-'+tag");
native=native.replace(/need\(row\['file'\] in \[[^\n]+/,'need(row[\'file\'] in '+JSON.stringify(Object.keys(before))+",'patch_out_of_scope')").replaceAll("row['file']=='backend/src/diagnostics/channel-evidence.js'","row['file']=='backend/src/diagnostics/channel-list-pilot.js'");
native=native.replace(/need\(name in \[[^\n]+/g,line=>line.includes('test_out_of_scope')?'need(name in '+JSON.stringify(tests)+",'test_out_of_scope');(app/'backend/test'/name).write_text(content)":'need(name in '+JSON.stringify(support)+",'support_out_of_scope');target=app/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_text(content)");
native=native.replace("'excludedPlatformTests':['PowerShell-only SCM Plan test']","'excludedPlatformTests':[]");
fs.writeFileSync(path.join(__dirname,'native-tests.py'),native);
fs.writeFileSync(path.join(__dirname,'PATCH.json'),JSON.stringify(bundle.patches,null,2)+'\n');
fs.writeFileSync(path.join(__dirname,'NATIVE-PAYLOAD.json.gz'),zlib.gzipSync(JSON.stringify({native,bundle})));
console.log(JSON.stringify({patches:bundle.patches.length,tests:tests.length,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'NATIVE-PAYLOAD.json.gz'))).digest('hex')}));
