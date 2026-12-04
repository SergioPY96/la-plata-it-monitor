const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../..'),edit=(file,fn)=>{const p=path.join(root,file);fs.writeFileSync(p,fn(fs.readFileSync(p,'utf8')));};
edit('frontend/index.html',s=>s.replace('      <p id="branches-message"',`      <section id="branch-cameras" class="branch-camera-panel" aria-labelledby="branch-cameras-title" aria-busy="false">
        <h3 id="branch-cameras-title">Cámaras: señal y grabación</h3>
        <p class="help">Estados independientes según comprobaciones guardadas. La señal no confirma grabación. En modo movimiento, no encontrar segmentos no demuestra una falla.</p>
        <div class="server-heading"><div><label for="branch-cameras-branch">Sucursal</label><select id="branch-cameras-branch"><option value="">Seleccione una sucursal</option></select></div><button id="branch-cameras-refresh" type="button" class="secondary" disabled>Actualizar cámaras</button></div>
        <p id="branch-cameras-message" role="status" aria-live="polite">Seleccione una sucursal para consultar sus cámaras.</p>
        <div id="branch-cameras-list"></div>
      </section>
      <p id="branches-message"`));
edit('frontend/js/inventory-app.js',s=>s.replace("import {initializeAlerts}","import {initializeBranchCameras} from './branch-cameras.js';\nimport {initializeAlerts}")
 .replace('  const notifications=initializeNotifications',`  const branchCameras=initializeBranchCameras({document,request,setTimer,clearTimer,onDevice:async(id,branchNumber)=>{dashboard.hide();find('#incidents').hidden=true;branchView.hidden=true;view.hidden=false;for(const tab of ['branches-tab','incidents-tab'])find('#'+tab).removeAttribute('aria-current');find('#devices-tab').setAttribute('aria-current','page');offset=0;filter.value=String(branchNumber);const expected=generation+1;await load();if(!destroyed&&generation===expected)await detail(id);},onIncidents:filters=>{dashboard.hide();incidents.open(filters);}});
  const notifications=initializeNotifications`)
 .replace('    notifications.setContext({base,token,authorized:canWrite,branches});','    notifications.setContext({base,token,authorized:canWrite,branches});\n    branchCameras.setContext({base,token,authorized:canWrite,branches});')
 .replace('destroy(){alerts.destroy();','destroy(){branchCameras.destroy();alerts.destroy();'));
edit('frontend/css/dashboard.css',s=>s+`\n/* Independent, dated camera observations; scoped to the branch panel. */
.branch-camera-panel{margin:1.5rem 0;padding:1.25rem;border:1px solid var(--border,#d7e2ee);border-radius:12px;background:var(--surface,#fff)}
.branch-camera-panel .server-heading{gap:1rem;flex-wrap:wrap}.branch-camera-panel select{min-width:220px}
.camera-recorder{margin-top:1.5rem;border-top:1px solid #d7e2ee;padding-top:1rem}.camera-recorder h4{margin:0}
.camera-recorder td{vertical-align:top}.camera-recorder small{display:block;max-width:26rem;margin-top:.4rem;color:#52657a;font-size:.8rem}
.camera-status{display:inline-block;border-radius:5px;padding:.25rem .45rem;background:#edf1f5;color:#41546a;font-size:.85rem}
.camera-status[data-state="signal_present"],.camera-status[data-state="recording_confirmed"]{background:#e2f3ea;color:#175a3a}
.camera-status[data-state="no_video"],.camera-status[data-state="failure_confirmed"]{background:#fce9e9;color:#962c2c}
.camera-status[data-state="no_segments_motion"]{background:#e8eff8;color:#234d7a}
.branch-camera-panel[data-stale="true"] [data-state]{outline:1px dashed #7b8b9e}
`);
