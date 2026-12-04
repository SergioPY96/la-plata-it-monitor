const fs=require('node:fs'),p=require('node:path');const root=process.cwd(),stage=p.join(root,'deployment/linux/production-6535');fs.mkdirSync(stage,{recursive:true});
const files=['backend/src/adapters/recorders/hikvision/digest.js','backend/src/adapters/recorders/hikvision/transport.js','backend/src/adapters/recorders/hikvision/index.js','backend/src/adapters/recorders/hikvision/discovery.js','backend/src/routes/discovery.js','frontend/js/inventory-api.js'];for(const f of files){const dest=p.join(stage,'baseline',f);fs.mkdirSync(p.dirname(dest),{recursive:true});fs.copyFileSync(f,dest);}
const file=files[0];let s=fs.readFileSync(file,'utf8');s=s.replace("const fail=()=>new DiagnosticError('authentication','Método de autenticación no compatible o rechazado.',401);",`const fail=()=>Object.assign(new DiagnosticError('authentication','No se pudo negociar HTTP Digest; las credenciales no fueron enviadas.',401),{authentication_reason:'challenge_invalid'});
// Separate challenges without splitting quoted commas (realm, qop, opaque).
export function authenticationChallenges(value){
  const values=Array.isArray(value)?value:[value];
  if(values.some(v=>typeof v!=='string')||values.join('').length>8192)throw fail();
  const result=[];
  for(const source of values){
    let start=0,quoted=false,escaped=false;
    for(let i=0;i<source.length;i++){
      const c=source[i];
      if(escaped){escaped=false;continue;}
      if(quoted&&c==='\\\\'){escaped=true;continue;}
      if(c==='"'){quoted=!quoted;continue;}
      if(c===','&&!quoted&&/^\\s*[!#$%&'*+.^_\x60|~0-9a-z-]+(?:\\s+|$)(?!\\s*=)/i.test(source.slice(i+1))){result.push(source.slice(start,i).trim());start=i+1;}
    }
    if(quoted||escaped)throw fail();
    result.push(source.slice(start).trim());
  }
  return result.filter(Boolean);
}
export function selectDigestChallenge(value){
  const challenges=authenticationChallenges(value),digests=challenges.filter(v=>/^Digest\\s/i.test(v));
  if(!digests.length)return null;
  for(const challenge of digests){try{digestAuthorization(challenge,{username:'validation',password:''},'/');return challenge;}catch{}}
  throw fail();
}`);
s=s.replace("const parameters={};const source=challenge.replace(/^Digest\\s+/i,'');",`const selected=authenticationChallenges(challenge).filter(v=>/^Digest\\s/i.test(v));
  if(selected.length!==1)throw fail();
  const parameters=Object.create(null);const source=selected[0].replace(/^Digest\\s+/i,'');`);
s=s.replace("if(opaque)parts.push", "if(opaque!==undefined)parts.push");fs.writeFileSync(file,s);
let t=fs.readFileSync(files[1],'utf8').replace("import { digestAuthorization }", "import { digestAuthorization,authenticationChallenges,selectDigestChallenge }");
t=t.replace("challenge:response.headers['www-authenticate']", "challenge:response.rawHeaders.flatMap((v,i,a)=>i%2===0&&v.toLowerCase()==='www-authenticate'?[a[i+1]]:[])");
t=t.replace("if(/^Digest\\s/i.test(result.challenge||''))authorization=digestAuthorization(result.challenge,credentials,path,{method});", "const digest=selectDigestChallenge(result.challenge);\n      if(digest)authorization=digestAuthorization(digest,credentials,path,{method});");
t=t.replace("/^Basic(?:\\s|$)/i.test(result.challenge||'')", "authenticationChallenges(result.challenge).some(v=>/^Basic(?:\\s|$)/i.test(v))");
t=t.replace("else throw new DiagnosticError('authentication','Autenticación no compatible; Basic solo se permite con HTTPS.',401);", "else throw Object.assign(new DiagnosticError('authentication','Autenticación no compatible; Basic solo se permite con HTTPS.',401),{authentication_reason:'challenge_invalid'});");
t=t.replace("throw httpFailure(new DiagnosticError('authentication','El DVR rechazó la autenticación.',401));", "throw httpFailure(Object.assign(new DiagnosticError('authentication','El DVR rechazó la autenticación.',401),{authentication_reason:result.status===403?'access_denied':'credentials_rejected'}));");fs.writeFileSync(files[1],t);
let a=fs.readFileSync(files[2],'utf8').replace("let category='normal';", "let category='normal',authentication_reason;").replace("throw new DiagnosticError(category,'La consulta no pudo completarse.');", "authentication_reason=error.authentication_reason;throw Object.assign(new DiagnosticError(category,'La consulta no pudo completarse.'),{authentication_reason});").replace("duration_ms:Math.max(0,finished-started),category", "duration_ms:Math.max(0,finished-started),category,...(authentication_reason?{authentication_reason}:{})");fs.writeFileSync(files[2],a);
let d=fs.readFileSync(files[3],'utf8');d=d.replace("const diagnostic=await", "const authFailure=(category,message)=>Object.assign(new DiagnosticError(category,message,400),{authentication_reason:diagnostic.attempts.find(a=>a.authentication_reason)?.authentication_reason});\n const diagnostic=await").replace("throw new DiagnosticError(diagnostic.device.category||'authentication','No se pudo validar identidad y autenticación del equipo.',400)","throw authFailure(diagnostic.device.category||'authentication','No se pudo validar identidad y autenticación del equipo.')").replace("throw new DiagnosticError(communication,'La detección no pudo completarse de forma confiable.',400)","throw authFailure(communication,'La detección no pudo completarse de forma confiable.')");fs.writeFileSync(files[3],d);
let r=fs.readFileSync(files[4],'utf8').replace("{error:error.message,category:error.category}","{error:error.message,category:error.category,...(['challenge_invalid','credentials_rejected','access_denied'].includes(error.authentication_reason)?{authentication_reason:error.authentication_reason}:{})}");fs.writeFileSync(files[4],r);
let u=fs.readFileSync(files[5],'utf8').replace("let category;try{category=(await response.json()).category;}catch{}", "let category,authReason;try{const data=await response.json();category=data.category;authReason=data.authentication_reason;}catch{}\n        const authMessages={challenge_invalid:'No se pudo negociar HTTP Digest con el DVR. Las credenciales no fueron enviadas; revise la compatibilidad del equipo.',credentials_rejected:'El DVR rechazó las credenciales o restringió la cuenta. Revise usuario, contraseña y estado de la cuenta antes de intentar nuevamente.',access_denied:'El DVR denegó el acceso. Revise los permisos ISAPI y las restricciones de la cuenta.'};").replace("(Object.hasOwn(diagnosticMessages,category)?diagnosticMessages[category]:undefined)","(category==='authentication'&&Object.hasOwn(authMessages,authReason)?authMessages[authReason]:Object.hasOwn(diagnosticMessages,category)?diagnosticMessages[category]:undefined)");fs.writeFileSync(files[5],u);
console.log('Updated',files.length,'files');