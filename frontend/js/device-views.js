// Presentation state only: switching tabs never requests data or changes permissions.
export function initializeDeviceViews({document,policy={},onSelect=()=>{}}){
 const f=id=>document.getElementById(id),root=f('devices-subtabs');if(!root)return {setContext(){},select(){},destroy(){}};
 const keys=['inventory','diagnostics','administration'];let identity='';
 function select(key,focus=false){if(!keys.includes(key))return;const host=f(key==='administration'?'admin-selection-host':'devices-shared-selection-host'),picker=document.querySelector('.device-selection');if(host&&picker&&picker.parentElement!==host)host.append(picker);f('devices').dataset.deviceView=key;for(const k of keys){const tab=f('devices-'+k+'-tab');tab.setAttribute('aria-selected',String(k===key));tab.tabIndex=k===key?0:-1;f('devices-'+k+'-pane').hidden=k!==key;}if(focus)f('devices-'+key+'-tab').focus();}
 function click(e){const tab=e.target.closest('[role=tab]');if(tab&&root.contains(tab))select(keys.find(k=>tab.id==='devices-'+k+'-tab'));}
 function keydown(e){const index=keys.findIndex(k=>e.target.id==='devices-'+k+'-tab');if(index<0)return;const next=e.key==='ArrowRight'?(index+1)%3:e.key==='ArrowLeft'?(index+2)%3:e.key==='Home'?0:e.key==='End'?2:null;if(next!==null){e.preventDefault();select(keys[next],true);}}
 const change=()=>{if(f('devices-selected').value)onSelect(f('devices-selected').value);};
 select('inventory');root.addEventListener('click',click);root.addEventListener('keydown',keydown);f('devices-selected').addEventListener('change',change);
 return {select,setContext(next){const selected=next.selected;const key=JSON.stringify([next.devices?.map(d=>[d.id,d.name,d.branch_number]),selected?.id]);
  if(key!==identity){identity=key;const list=[...(next.devices||[])];if(selected&&!list.some(d=>String(d.id)===String(selected.id)))list.push(selected);const picker=f('devices-selected');picker.replaceChildren();const empty=document.createElement('option');empty.value='';empty.textContent='Seleccione un equipo del inventario';picker.append(empty);for(const device of list){const o=document.createElement('option');o.value=String(device.id);o.textContent=String(device.branch_number).padStart(2,'0')+' · '+device.name;picker.append(o);}picker.value=selected?String(selected.id):'';}
  f('devices-selected-summary').textContent=selected?'Sucursal '+String(selected.branch_number).padStart(2,'0')+' · '+selected.name+' · '+(selected.model||'Modelo no informado'):'Sin equipo seleccionado.';
  f('devices-diagnostics-empty').hidden=!!selected;f('device-admin-selection').hidden=!selected;
  const recorder=!!selected&&['dvr','nvr'].includes(selected.device_type);
  const adminTitle=f('admin-selected')?.querySelector('h3');if(adminTitle)adminTitle.textContent=selected&&!recorder?'Administración del equipo seleccionado':'Administración del DVR seleccionado';
  const factsHost=f(recorder?'diagnostic-inventory-facts-host':'device-basic-identification');if(factsHost)factsHost.append(f('device-facts'));if(f('device-basic-identification'))f('device-basic-identification').hidden=recorder||!selected;
  for(const id of ['diagnostic-credentials','recording-monitor-settings'])f(id).hidden=!recorder;
  for(const id of ['diagnostic-panel','recordings-panel','recorder-channels']){const group=f(id).closest('.device-disclosure');if(group)group.hidden=!recorder;}
  f('devices-diagnostics-access').textContent=(next.authorized||next.canRead)?'':'Información restringida. Los resultados técnicos protegidos y el historial requieren autorización del servidor. No se infiere un estado normal.';
  f('devices-admin-controls').disabled=policy.development===true;
  if(f('device-selected-admin-controls'))f('device-selected-admin-controls').disabled=policy.development===true||!next.authorized;if(f('admin-selected-empty'))f('admin-selected-empty').hidden=!!selected;
  f('devices-admin-restriction').textContent=policy.development===true?'DESARROLLO · SOLO LECTURA. Las operaciones administrativas están bloqueadas; no se utiliza la autorización de producción.':next.authorized?'Administración autorizada. Se mantienen las confirmaciones de cada operación.':policy.authenticationLab?'Inicie sesión en Acceso administrativo para habilitar las operaciones protegidas.':'Información restringida. Autorice este equipo para administrar dispositivos.';
 },destroy(){root.removeEventListener('click',click);root.removeEventListener('keydown',keydown);f('devices-selected').removeEventListener('change',change);}};
}
