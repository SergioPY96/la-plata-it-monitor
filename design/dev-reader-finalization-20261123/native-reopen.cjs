// A second fresh Tauri process must restore its own DPAPI reader without prompting.
// Expiry renewal was already measured by native-real.cjs; do not repeat that claim here.
const fs=require('fs'),Module=require('module');let source=fs.readFileSync(__dirname+'/native-real.cjs','utf8');
source=source.replaceAll('NATIVE-REAL','NATIVE-REOPEN').replaceAll('native-real','native-reopen').replaceAll('305000','1000').replace('renewalAfterFiveMinutes:true','renewalAfterFiveMinutes:false,reopenPersistence:true');
const m=new Module(__filename,module);m.filename=__filename;m.paths=module.paths;m._compile(source,__filename);
