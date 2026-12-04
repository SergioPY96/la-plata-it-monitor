// Assemble a separate candidate; never writes into the original frontend or r5.
const fs=require('fs'),path=require('path');const stage=__dirname,dir=path.join(stage,'frontend');
fs.cpSync(path.resolve(stage,'../../frontend'),dir,{recursive:true,force:true});
const edit=(name,fn)=>{const p=path.join(dir,name);fs.writeFileSync(p,fn(fs.readFileSync(p,'utf8')));};
edit('js/runtime-policy.js',s=>s.replace("const lab = Object.getOwnPropertyDescriptor(scope, '__LA_PLATA_AUTH_LAB__');","const lab = Object.getOwnPropertyDescriptor(scope, '__LA_PLATA_AUTH_LAB__');\n  const persistent=Object.getOwnPropertyDescriptor(scope,'__LA_PLATA_PERSISTENT_AUTH__');\n  const persistentClient=initialized&&flag.value===false&&persistent?.value===true&&persistent.writable===false&&persistent.configurable===false;") .replace('    development:','    persistentClient,\n    development:'));
for(const f of ['admin-native.js','app.js','device-views.js','inventory-app.js','persistent-auth-bridge.js'])edit('js/'+f,s=>s.replaceAll('policy.authenticationLab','policy.persistentClient').replaceAll('getRuntimePolicy().authenticationLab','getRuntimePolicy().persistentClient'));
edit('js/persistent-auth-bridge.js',s=>s.replaceAll("'auth_lab'","'persistent_auth'").replaceAll('AUTH_LAB_CONTEXT_REQUIRED','PERSISTENT_CONTEXT_REQUIRED'));
edit('js/app.js',s=>s.replace("document.documentElement.classList.add('auth-lab')","document.documentElement.classList.add('auth-lab','persistent-release')"));
edit('js/persistent-auth-ui.js',s=>s.replace('DESARROLLO · AUTENTICACIÓN AISLADA · DATOS SIMULADOS. No ingrese credenciales reales.','La consulta permanece disponible sin login. La administración requiere una sesión verificada por el servidor.'));
fs.copyFileSync(path.join(stage,'recovery-ui.js'),path.join(dir,'js/recovery-ui.js'));
edit('js/persistent-auth-ui.js',s=>"import {initializeRecoveryCodes} from './recovery-ui.js';\n"+s.replace(' await render();setTimer(render,30000);',' await render();initializeRecoveryCodes({document:doc,request,host:box});setTimer(render,30000);'));
edit('js/workspace-layout.js',s=>s.replace('DESARROLLO</strong><p>Autenticación aislada<br>Datos simulados · HTTPS local','CANDIDATO</strong><p>Validación aislada<br>Sesión nativa · HTTPS'));
console.log('Separate frontend assembled; root frontend unchanged');
