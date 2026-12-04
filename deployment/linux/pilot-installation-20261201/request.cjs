// Credentials remain exclusively in the existing SSH broker process.
const fs=require('fs'),path=require('path');let code=fs.readFileSync(path.join(__dirname,process.argv[2]),'utf8');
for(const [key,file]of [['NATIVE','../backup-stream-validation-20261130/cas-NATIVE-VERIFIED.json'],['WORKER','apply-worker.py'],['OBSERVER_INSTALLER','../pilot-operational-20261130/install-observer.py'],['API_CHECK','api-check.cjs']]){
 if(code.includes('__'+key+'_BASE64__'))code=code.replaceAll('__'+key+'_BASE64__',fs.readFileSync(path.join(__dirname,file)).toString('base64'));
}
process.stdout.write(JSON.stringify({action:'exec',code,output:process.argv[3],timeout:Number(process.argv[4])||120000}));
