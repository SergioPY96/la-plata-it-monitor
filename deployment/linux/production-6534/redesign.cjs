const fs=require('fs'),path=require('path');const root='C:/Proyectos/la-plata-it-monitor';
const {JSDOM}=require(path.join(root,'desktop/node_modules/jsdom'));
const file=path.join(root,'frontend/index.html'),dom=new JSDOM(fs.readFileSync(file,'utf8')),d=dom.window.document;
const el=id=>d.getElementById(id);
const header=d.querySelector('.brand'),logo=header.querySelector('img'),bell=el('notifications-bell'),serverStatus=el('server-status'),settings=el('server-settings');
logo.setAttribute('width','34');logo.setAttribute('height','34');
header.replaceChildren();header.append(logo);
const brand=d.createElement('div');brand.className='brand-copy';brand.innerHTML='<p class="brand-kicker">LA PLATA · SOPORTE IT</p><h1 id="welcome-title">Centro de monitoreo</h1>';header.append(brand);
const tools=d.createElement('div');tools.className='header-tools';tools.append(serverStatus,bell,settings);header.append(tools);
settings.classList.add('connection-settings');settings.querySelector('summary').textContent='Servidor';settings.querySelector('form').classList.add('connection-popover');
el('config-message').setAttribute('aria-live','polite');
d.querySelector('.intro').remove();d.querySelector('section.server').remove();
el('dashboard-tab').textContent='Resumen';el('dashboard').querySelector('.eyebrow').textContent='OPERACIÓN DIARIA';el('dashboard-title').textContent='Resumen general';
const top=el('dashboard').querySelector('.dashboard-heading');top.querySelector('p.help')?.remove();el('dashboard-refresh').textContent='Actualizar';
const runtime=el('dashboard-runtime');runtime.classList.add('runtime-pill');top.querySelector('.actions').prepend(runtime);
const main=el('alerts-summary');main.className='operations-overview';main.removeAttribute('aria-labelledby');
const oldMetrics=el('dashboard').querySelector('.dashboard-metrics');oldMetrics.remove();
const defs=[
 ['dashboard-count-branches','Sucursales','building','neutral'],
 ['dashboard-count-monitored','DVR monitoreados','monitor','monitoring'],
 ['alerts-count-active','Incidencias activas','alert','issues'],
 ['alerts-count-branches','Sucursales con problemas','pin','issues'],
 ['alerts-count-signal','Cámaras sin señal','camera','issues'],
 ['alerts-count-hdd','HDD con fallas','disk','issues']
];
const paths={building:'<path d="M4 21V5l8-3 8 3v16M2 21h20M9 21v-5h6v5M8 7h1m6 0h1M8 11h1m6 0h1"/>',monitor:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4M7 12l3-4 3 3 4-3"/>',alert:'<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v5m0 3v.1"/>',pin:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><path d="M12 6v5m0 3v.1"/>',camera:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3M8 10h3"/>',disk:'<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="11" r="4"/><path d="m12 11 3-2M8 18h1m6 0h1"/>'};
const metrics=d.createElement('div');metrics.className='overview-metrics';metrics.setAttribute('aria-label','Seis indicadores del monitoreo');
for(const [id,label,icon,tone]of defs){
 const value=el(id);const card=d.createElement('article');card.className='overview-metric';card.dataset.kind=tone;
 card.innerHTML='<div class="metric-label"><span>'+label+'</span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[icon]+'</svg></div>';
 // Dashboard metric values were inside the removed metric group.
 const count=value||oldMetrics.querySelector('#'+id);card.append(count);metrics.append(card);
}
const details=d.createElement('details');details.id='alerts-verification-panel';details.className='secondary-panel';
const existingDetails=main.querySelector('details');details.innerHTML='<summary>Grabaciones y verificaciones</summary><div class="verification-content"></div>';
const content=details.querySelector('div');while(existingDetails.firstChild){const child=existingDetails.firstChild;if(child.tagName==='SUMMARY')child.remove();else content.append(child);}
const extra=d.createElement('p');extra.className='verification-totals';
extra.append('Conexión: ',el('alerts-count-offline'),' DVR con incidencia · Grabación: ',el('alerts-count-recording'),' interrupciones confirmadas.');content.prepend(extra);
const verificationRefresh=el('alerts-refresh');verificationRefresh.textContent='Actualizar verificaciones';content.append(verificationRefresh);
const active=d.createElement('section');active.className='home-incidents';active.setAttribute('aria-labelledby','home-incidents-title');
active.innerHTML='<div class="home-section-heading"><div><h3 id="home-incidents-title">Incidencias activas</h3><p id="alerts-status" class="overview-note" role="status" aria-live="polite">Sin consultar</p></div></div><div class="table-scroll"><table id="home-incidents-table"><caption class="sr-only">Incidencias activas por sucursal, equipo, falla y estado</caption><colgroup><col class="home-col-branch"><col class="home-col-device"><col class="home-col-problem"><col class="home-col-state"></colgroup><thead><tr><th>Sucursal</th><th>Equipo</th><th>Falla</th><th>Estado</th></tr></thead><tbody id="home-incidents-list"></tbody></table></div><div class="overview-footer"><span id="alerts-updated">Sin actualización</span><span id="home-incidents-page"></span></div>';
const openAlerts=el('alerts-open');openAlerts.textContent='Ver todas las incidencias';active.querySelector('.home-section-heading').append(openAlerts);
main.replaceChildren(metrics,active,details);
const branchBrowser=d.createElement('details');branchBrowser.id='dashboard-branch-browser';branchBrowser.className='secondary-panel';branchBrowser.innerHTML='<summary>Explorar sucursales y equipos</summary><div class="branch-browser-content"></div>';
const branchContent=branchBrowser.querySelector('div');
const inventory=d.createElement('p');inventory.className='inventory-totals';inventory.innerHTML='<span id="dashboard-count-devices">—</span> equipos registrados · <span id="dashboard-count-dvrs">—</span> DVR registrados · <span id="dashboard-count-monitored-devices">—</span> equipos habilitados';branchContent.append(inventory);
const dash=el('dashboard');for(const selector of ['.dashboard-filters','.dashboard-refresh-line','#dashboard-message','#dashboard-table','#dashboard-devices']){const node=dash.querySelector(selector);if(node)branchContent.append(node);}
const pagination=[...dash.children].find(n=>n.classList.contains('inventory-pagination'));if(pagination)branchContent.insertBefore(pagination,branchContent.querySelector('#dashboard-devices'));
dash.append(main,branchBrowser);el('dashboard-auto').checked=true;
el('dashboard-message').dataset.error='false';
const css=d.createElement('link');css.rel='stylesheet';css.href='./css/dashboard.css';d.head.append(css);
fs.writeFileSync(file,dom.serialize());dom.window.close();
