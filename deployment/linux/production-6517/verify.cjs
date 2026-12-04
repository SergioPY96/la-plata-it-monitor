// Solo lectura/offline: no instala, ejecuta backend ni autoriza el piloto.
const fs=require('node:fs'),path=require('node:path');
const base=require('../production-6512/verify.cjs'),L=require('../lib.cjs');
function verify(root,options={}){
 const report=base.verify(root,options),{manifest:m}=L.verifyBundle(root);
 if(m.deliveryStage!=='6.5.17'||m.applicationStage!=='6.5.16'||m.realPilotApproved!==false)throw Error('Entrega 6517 no reconocida');
 const proof=JSON.parse(fs.readFileSync(path.join(root,'linux/production-6517/application.json')));
 if(proof.applicationStage!=='6.5.16'||!Array.isArray(proof.runtime)||proof.runtime.length<4)throw Error('Falta contrato 6516');
 const seen=new Set();
 for(const f of proof.runtime){if(!/^backend\/src\/[A-Za-z0-9_./-]+\.js$/.test(f.file)||f.file.split('/').includes('..')||seen.has(f.file)||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('Fuente no permitida');seen.add(f.file);if(!m.files.some(e=>e.file==='release/'+f.file&&e.sha256===f.sha256))throw Error('Backend distinto de la version probada');}
 for(const f of ['backend/src/monitoring/light-probes.js','backend/src/monitoring/service.js','backend/src/inventory/service.js','backend/src/routes/inventory.js'])if(!seen.has(f))throw Error('Contrato de capacidad incompleto');
 if(!m.files.some(f=>f.file==='linux/production-6517/PILOTO.md'))throw Error('Falta procedimiento');
 return {...report,deliveryStage:m.deliveryStage,applicationStage:m.applicationStage,realPilotApproved:false,securityProfile:'6.5.12',applicationSourcesVerified:true};
}
module.exports={verify};if(require.main===module){try{const args=process.argv.slice(2);if(args.length<1||args.length>2||args.length===2&&args[1]!=='--require-target-runtime')throw Error('arguments');console.log(JSON.stringify(verify(path.resolve(args[0]),{requireTargetRuntime:args.length===2})));}catch{console.error('Entrega 6517 no verificada; no instalar ni iniciar.');process.exitCode=1;}}
