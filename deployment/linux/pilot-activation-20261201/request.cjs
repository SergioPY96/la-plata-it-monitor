// In-memory SSH broker receives scripts only. No credential handling in files.
const fs=require('fs'),path=require('path');let code=fs.readFileSync(path.join(__dirname,process.argv[2]),'utf8');
for(const [name,file]of [['SANDBOX_PROBE','sandbox-probe.cjs'],['ACTIVATOR','activate.py']])if(code.includes('__'+name+'_BASE64__'))code=code.replaceAll('__'+name+'_BASE64__',fs.readFileSync(path.join(__dirname,file)).toString('base64'));
process.stdout.write(JSON.stringify({action:'exec',code,output:process.argv[3],timeout:Number(process.argv[4])||120000}));
