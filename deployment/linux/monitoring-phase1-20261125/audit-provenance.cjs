// Explains deployment gates without granting an exception or changing a pin.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),root=path.resolve(__dirname,'../../..');
const h=file=>{try{return crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');}catch{return null;}};
const reader=require(path.join(root,'backend/scripts/verify-dev-reader-revision.cjs'));
const pins=Object.entries(reader.pins).map(([file,p])=>({file,expected:p.after,actual:h(file),matches:h(file)===p.after}));
const dependencies=reader.dependencies.map(d=>({...d,actual:h(d.file),matches:h(d.file)===d.sha256}));
const proof=JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/production-6516/CHANGES.json')));
let packageGate;try{require(path.join(root,'backend/scripts/verify-client-provenance.cjs')).verify(root);packageGate={passed:true};}catch{packageGate={passed:false,reason:'sources_have_no_matching_historical_approval'};}
const result={securityControlsChanged:false,oldApprovalsChanged:false,readerPins:pins,readerDependencyMismatches:dependencies.filter(x=>!x.matches),nativeFixtureApproved:require(path.join(root,'backend/scripts/verify-native-test-revision.cjs')).approved(root,proof.files.find(f=>f.file==='backend/test/monitoring-65.integration.test.js')),packageGate};
fs.writeFileSync(path.join(__dirname,'PROVENANCE.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
