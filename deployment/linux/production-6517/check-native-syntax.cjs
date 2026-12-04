// Compila fuentes por stdin; no las ejecuta ni crea archivos.
const os=require('node:os'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
function check(sources){
 if(process.platform!=='linux'||process.arch!=='x64'||!/^v24\./.test(process.version)||process.getuid()===0||os.userInfo().username!=='lpsupp'||!Object.values(os.networkInterfaces()).flat().some(i=>i?.address==='10.0.111.140'))throw Error('wrong_origin');
 if(!Array.isArray(sources)||sources.length>10||sources.some(s=>!['module','commonjs'].includes(s.type)||typeof s.code!=='string'||Buffer.byteLength(s.code)>50000))throw Error('invalid_sources');
 const files=sources.map(s=>{const result=spawnSync(process.execPath,['--check','--input-type='+s.type],{input:s.code,encoding:'utf8',timeout:5000,maxBuffer:65536,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});return {name:s.name,sha256:crypto.createHash('sha256').update(s.code).digest('hex'),syntaxValid:!result.error&&result.status===0};});
 return {stage:'6.5.17',atUtc:new Date().toISOString(),node:process.version,os:process.platform,architecture:process.arch,files,backendExecuted:false,dependencyImportsExecuted:false,filesWritten:false,databaseConnections:0,isapiRequests:0,fullIntegrationValidated:false};
}
module.exports={check};
