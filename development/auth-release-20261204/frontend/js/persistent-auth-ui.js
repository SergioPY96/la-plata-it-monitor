import {initializeRecoveryCodes} from './recovery-ui.js';
import {invoke} from './persistent-auth-bridge.js';

export async function startAuthUi({document:doc=document,request=invoke,setTimer=setInterval}={}) {
 const box=doc.createElement('section');
 box.id='persistent-login';box.className='card';box.setAttribute('aria-labelledby','persistent-title');
 box.innerHTML='<h4 id="persistent-title">Acceso administrativo</h4><p class="help">La consulta permanece disponible sin login. La administración requiere una sesión verificada por el servidor.</p><p id="auth-status" role="status">Validando sesión…</p><div id="persistent-signin"><form id="persistent-form"><label>Usuario <input id="persistent-user" autocomplete="username" required></label><label>Contraseña <input id="persistent-password" type="password" autocomplete="current-password" required></label><button>Iniciar sesión administrativa</button></form><details id="persistent-recovery-details"><summary>Recuperación protegida</summary><form id="persistent-recovery"><label>Usuario <input name="username" autocomplete="username" required></label><label>Código de recuperación <input name="code" type="password" autocomplete="off" required></label><label>Contraseña nueva <input name="password" type="password" autocomplete="new-password" required></label><button>Recuperar contraseña</button></form></details></div><button id="persistent-logout" type="button" hidden>Cerrar sesión</button><p id="auth-message" role="status"></p>';
 const host=doc.getElementById('admin-general');
 host.insertBefore(box,doc.getElementById('devices-admin-controls'));
 const find=id=>doc.getElementById(id);
 find('backend-url').readOnly=true;
 doc.querySelector('#server-form button[type=submit]').disabled=true;
 find('clear-url').disabled=true;
 let previous;
 function present(authenticated,message) {
  box.dataset.authenticated=String(authenticated);
  find('auth-status').textContent=message;
  find('persistent-signin').hidden=authenticated;
  find('persistent-form').hidden=authenticated;
  find('persistent-logout').hidden=!authenticated;
  if(authenticated){find('persistent-form').reset();find('persistent-recovery').reset();find('persistent-recovery-details').open=false;}
  if(previous!==authenticated){previous=authenticated;doc.dispatchEvent(new doc.defaultView.Event('persistent-auth-changed'));}
 }
 async function render() {
  try{const s=await request('refresh_access');present(s.authenticated===true,s.authenticated?'Administración autenticada · Sesión validada por el servidor.':'Consulta sin login disponible. Inicie sesión para administrar.');}
  catch{present(false,'Sin conexión: autorización no verificable; operaciones administrativas bloqueadas.');}
 }
 find('persistent-form').onsubmit=async event=>{
  event.preventDefault();const input=find('persistent-password'),password=input.value;input.value='';find('auth-message').textContent='';
  try{await request('login',{username:find('persistent-user').value,password});await render();}
  catch{find('auth-message').textContent='Inicio de sesión rechazado. Verifique sus credenciales y la conexión.';await render();}
 };
 find('persistent-logout').onclick=async()=>{
  find('auth-message').textContent='';
  try{await request('logout');await render();}
  catch{present(false,'No se pudo verificar el cierre de sesión; operaciones administrativas bloqueadas.');find('auth-message').textContent='Reintente el cierre cuando se recupere la conexión.';find('persistent-logout').hidden=false;}
 };
 find('persistent-recovery').onsubmit=async event=>{
  event.preventDefault();const form=event.currentTarget,values=Object.fromEntries(new doc.defaultView.FormData(form));form.reset();
  try{await request('recover',values);await render();find('auth-message').textContent='Contraseña restablecida. Inicie sesión nuevamente.';}
  catch{find('auth-message').textContent='Recuperación no autorizada.';}
 };
 find('dashboard-authorize')?.addEventListener('click',event=>{
  event.preventDefault();event.stopImmediatePropagation();find('devices-tab').click();find('devices-administration-tab').click();box.scrollIntoView({block:'nearest'});find(previous?'persistent-logout':'persistent-user').focus();
 },true);
 await render();initializeRecoveryCodes({document:doc,request,host:box});setTimer(render,30000);
 return {refresh:render};
}
