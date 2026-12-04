// Reuses the connection form and handlers installed by initializeApp.
// Navigation and a mirrored status do not issue requests or change authorization.
export function initializeConnectionSettings({document:doc=document,button,nav,main}={}) {
 const find=id=>doc.getElementById(id),old=find('server-settings'),form=find('server-form');
 const openInitially=old.open===true;
 const screen=doc.createElement('section');screen.id='workspace-settings-screen';screen.className='branches workspace-settings-screen';screen.hidden=true;screen.setAttribute('aria-labelledby','workspace-settings-title');
 screen.innerHTML='<h2 id="workspace-settings-title" tabindex="-1">Configuración</h2><p class="help">Dirección y estado de conexión de este cliente.</p><section id="workspace-connection-card" class="workspace-card" aria-labelledby="workspace-connection-title"><h3 id="workspace-connection-title">Conexión al servidor</h3><p id="workspace-connection-status" class="server-status" role="status" aria-live="polite"></p></section>';
 const card=screen.querySelector('#workspace-connection-card');
 form.classList.remove('connection-popover');form.classList.add('connection-panel');card.append(form);
 // Preserve the identifier for compatibility, removing the summary and popover.
 card.id='server-settings';old.remove();
 if(form.querySelector('#backend-url').readOnly){const note=doc.createElement('p');note.className='help';note.id='workspace-connection-restriction';note.textContent='Laboratorio aislado: la dirección está fijada al servidor local de pruebas. Guardar y borrar permanecen bloqueados para conservar el aislamiento.';form.prepend(note);}
 main.insertBefore(screen,main.querySelector('footer'));
 button.setAttribute('aria-controls',screen.id);
 const source=find('server-status'),target=screen.querySelector('#workspace-connection-status');
 const sync=()=>{target.textContent=source.textContent;target.dataset.state=source.dataset.state;};
 const observer=new doc.defaultView.MutationObserver(sync);observer.observe(source,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['data-state']});sync();
 function show(){
  for(const id of ['dashboard','branches','technical-directory','devices','incidents','notifications']){const view=find(id);if(view)view.hidden=true;}
  find('notifications-bell')?.setAttribute('aria-expanded','false');
  for(const link of nav.querySelectorAll('[aria-current]'))link.removeAttribute('aria-current');
  screen.hidden=false;button.setAttribute('aria-current','page');find('workspace-settings-title').focus();
 }
 function leave(event){if(!event.target.closest('a'))return;screen.hidden=true;button.removeAttribute('aria-current');}
 button.addEventListener('click',show);nav.addEventListener('click',leave,true);
 if(openInitially)show();
 return {show,destroy(){observer.disconnect();button.removeEventListener('click',show);nav.removeEventListener('click',leave,true);}};
}
