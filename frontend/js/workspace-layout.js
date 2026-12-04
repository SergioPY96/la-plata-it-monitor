import {initializeConnectionSettings} from './connection-settings-screen.js';
// Presentation only. Move existing nodes, preserving handlers, state and permissions.
export function initializeWorkspace({document:doc=document}={}) {
 if(doc.getElementById('workspace-sidebar'))return;
 const find=id=>doc.getElementById(id),main=doc.querySelector('main.welcome'),nav=doc.querySelector('.module-nav');
 doc.documentElement.classList.add('workspace-layout');
 const paths={home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',branches:'M4 21V5h16v16M8 9h1m6 0h1M8 13h1m6 0h1M9 21v-4h6v4',directory:'M4 3h16v18H4ZM8 7h8M8 11h8M8 15h4',devices:'M3 4h18v13H3ZM8 21h8m-4-4v4',alerts:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',search:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 6 6',add:'M12 4v16M4 12h16',account:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21a8 8 0 0 1 16 0'};
 function icon(key){const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');for(const [name,value] of Object.entries({viewBox:'0 0 24 24',width:'22',height:'22',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(name,value);const p=doc.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[key]);svg.append(p);return svg;}
 const aside=doc.createElement('aside');aside.id='workspace-sidebar';aside.setAttribute('aria-label','Módulos de La Plata IT Monitor');
 const brand=doc.createElement('div');brand.className='workspace-brand';brand.innerHTML='<img src="./assets/app-icon.svg" width="40" height="40" alt=""><strong>La Plata<br>IT Monitor</strong>';
 aside.append(brand);
 for(const [id,key] of [['dashboard-tab','home'],['branches-tab','branches'],['technical-directory-tab','directory'],['devices-tab','devices'],['incidents-tab','alerts']]){
  const link=find(id),label=doc.createElement('span');label.className='workspace-nav-label';while(link.firstChild)label.append(link.firstChild);link.setAttribute('aria-label',label.textContent.trim().replace(/\s+[—\d]+$/,''));link.title=link.getAttribute('aria-label');link.prepend(icon(key));link.append(label);
 }
 aside.append(nav);
 const settings=doc.createElement('button');settings.id='workspace-settings';settings.type='button';settings.className='workspace-settings';settings.append(icon('settings'),doc.createTextNode('Configuración'));settings.setAttribute('aria-label','Configuración del servidor');aside.append(settings);
 const footer=doc.createElement('div');footer.className='workspace-environment';footer.innerHTML='<span class="workspace-env-label">Entorno</span><strong>DESARROLLO</strong><p>Autenticación aislada<br>Datos simulados · HTTPS local</p>';aside.append(footer);
 doc.body.prepend(aside);
 const header=doc.querySelector('header.brand');header.classList.add('workspace-topbar');
 const account=doc.createElement('button');account.id='workspace-session';account.type='button';account.className='secondary workspace-session';account.append(icon('account'));const accountText=doc.createElement('span');accountText.id='workspace-session-label';account.append(accountText);account.onclick=()=>{find('devices-tab').click();find('devices-administration-tab').click();find('persistent-login').scrollIntoView?.({block:'nearest'});find(find('persistent-login').dataset.authenticated==='true'?'persistent-logout':'persistent-user').focus();};doc.querySelector('.header-tools').append(account);
 const intro=doc.createElement('p');intro.className='workspace-device-intro';intro.textContent='Inventario, diagnósticos y administración de los equipos de las sucursales.';find('devices-subtabs').before(intro);
 const general=find('admin-general'),controls=find('devices-admin-controls');general.classList.add('workspace-admin-general');
 const grid=doc.createElement('div');grid.id='workspace-admin-grid';general.append(grid);
 // Login must remain outside the disabled administration fieldset.
 grid.append(find('persistent-login'),controls);
 const quick=doc.createElement('section');quick.id='workspace-quick';quick.className='workspace-card';quick.innerHTML='<h3>Acciones rápidas</h3><p class="help">Operaciones habituales, sujetas a los permisos de la sesión.</p>';
 const actions=find('device-detect').parentElement;actions.classList.add('workspace-quick-actions');
 for(const [id,key,description] of [['device-detect','search','Validar un destino autorizado'],['device-new','add','Agregar un equipo al inventario']]){const button=find(id),label=doc.createElement('strong');label.textContent=button.textContent;button.replaceChildren(icon(key),label);const small=doc.createElement('span');small.textContent=description;button.append(small);}
 const configShortcut=doc.createElement('button');configShortcut.id='workspace-config-shortcut';configShortcut.type='button';configShortcut.className='secondary';configShortcut.append(icon('settings'));const configLabel=doc.createElement('strong');configLabel.textContent='Configuración';configShortcut.append(configLabel);const small=doc.createElement('span');small.textContent='Consultar opciones de monitoreo';configShortcut.append(small);actions.append(configShortcut);quick.append(actions);controls.append(quick);
 function card(id,title,description,node){const section=doc.createElement('section');section.id=id;section.className='workspace-card';const heading=doc.createElement('h3');heading.textContent=title;const hint=doc.createElement('p');hint.className='help workspace-card-hint';hint.textContent=description;section.append(heading,hint,node);controls.append(section);return section;}
 card('workspace-detection','Detectar equipo','Use «Detectar equipo» para abrir el formulario existente. Solo se consulta el destino autorizado al confirmar la operación.',find('device-detection-form'));
 card('workspace-registration','Registrar dispositivo','Use «Registrar dispositivo» para ingresar los datos del nuevo equipo.',find('admin-registration-editor-host'));
 const configuration=find('global-interval-panel').closest('details');card('workspace-configuration','Configuración de monitoreo','Intervalos y opciones globales; los cambios mantienen sus confirmaciones y permisos.',configuration);
 configShortcut.onclick=()=>{configuration.open=true;configuration.scrollIntoView?.({block:'nearest'});configuration.querySelector('summary').focus();};
 const sync=()=>{const authenticated=find('persistent-login').dataset.authenticated==='true';accountText.textContent=authenticated?'Administración · Sesión verificada':'Administración · Solo consulta';account.dataset.authenticated=String(authenticated);find('persistent-title').textContent=authenticated?'Sesión administrativa activa':'Acceso administrativo';};
 doc.addEventListener('persistent-auth-changed',sync);sync();
 main.classList.add('workspace-content');
 initializeConnectionSettings({document:doc,button:settings,nav,main});
}
