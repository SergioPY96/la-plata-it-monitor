const fs=require('node:fs'),path=require('node:path');const project=path.resolve(__dirname,'../../..');
let s=fs.readFileSync(project+'/deployment/linux/pilot-0103-concurrency-20261128/native.test.cjs','utf8');
s=s.replace("require('./pilot-api.cjs')","require('../pilot-0103-concurrency-20261128/pilot-api.cjs')");
const marker=' console.log(JSON.stringify({productionChanged:false';if(!s.includes(marker))throw Error('native_insertion_marker');
s=s.replace(marker,()=>fs.readFileSync(__dirname+'/native-extra.cjs.txt','utf8')+'\n'+marker);
fs.writeFileSync(__dirname+'/native.test.cjs',s);console.log('Native integration generated; original tests preserved.');
