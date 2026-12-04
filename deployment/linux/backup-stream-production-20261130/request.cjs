// Emits a broker request; never accepts or stores credentials.
const fs=require('node:fs'),path=require('node:path');
let code=fs.readFileSync(path.join(__dirname,process.argv[2]),'utf8');
for(const [key,file] of [['APPLY_WORKER','apply-worker.py'],['METRICS','metrics.py']])code=code.replaceAll('__'+key+'_BASE64__',fs.readFileSync(path.join(__dirname,file)).toString('base64'));
process.stdout.write(JSON.stringify({action:'exec',code,output:process.argv[3],timeout:Number(process.argv[4])||120000}));
