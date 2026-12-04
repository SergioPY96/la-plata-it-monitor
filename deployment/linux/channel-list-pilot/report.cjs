// Report writer: file-only; no database or network access.
const fs=require('fs'),path=require('path');
const WORK='/var/lib/la-plata-it-monitor-pilot/channel-list-pilot-observer/data';
function render(approval,observations,final,stopped){
 const fmt=v=>v?new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium',hour12:false}).format(new Date(v)):'Pendiente';
 const reference=approval?.independentVideoReference;
 const rows=(observations?.checks||[]).flatMap(c=>(c.channels||[]).filter(x=>x.number>=3&&x.number<=8).map(x=>'| '+[c.id,fmt(c.at),String(x.number).padStart(2,'0'),x.online??'?',x.signal??'?',x.record??'?',x.enabled===null?'No informado':String(x.enabled),x.state,c.analysis.contradiction?'Contradicción':c.analysis.experimental?'Experimental':'Método anterior'].join(' | ')+' |'));
 return '# Piloto ChanStatusList — sucursal 01\n\n'+(final?.completed?'Se observaron cuatro comprobaciones automáticas consecutivas coherentes.':stopped?'Piloto detenido: '+stopped.reason:final?'Ventana finalizada sin cuatro comprobaciones válidas consecutivas.':'Piloto pendiente de finalizar.')+'\n\nInicio efectivo: '+fmt(approval?.policy.not_before)+'. Caducidad máxima: '+fmt(approval?.policy.expires_at)+'.\n\nPolítica retirada: '+String(final?.policyRemoved??stopped?.disabled??false)+'. Backend saludable al cierre: '+String(final?.backendHealthy??false)+'. Nuevas consultas DVR: 0; intervalos sin cambios. Lite 63 y habilitación global permanecen desactivados.\n\nReferencia iVMS comunicada por el usuario antes de la ventana: '+(reference?reference.channels.join(', ')+' con imagen; registrada '+fmt(reference.recorded_at):'pendiente')+'. No equivale a una comprobación de imagen simultánea con cada ciclo.\n\n| Check | Paraguay | Canal | online | signal | record | Habilitación | Estado | Comparación |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n'+rows.join('\n')+'\n\nLa coherencia de flags no sustituye el contraste independiente de imagen en iVMS. La confirmación externa debe documentarse antes de recomendar una habilitación global. El parser anterior rechazaba esta envoltura; las últimas observaciones legacy previas están conservadas en PILOT-OBSERVATIONS.json. No se consultó otra vez el DVR para obtenerlas. Ninguna muestra histórica se presentó como una comprobación nueva.\n';
}
async function main(){
 if(process.platform!=='linux'||process.argv[2]!=='WRITE_APPROVED_PILOT_REPORT')throw Error('explicit_action_required');
 const config=JSON.parse(fs.readFileSync('/var/lib/la-plata-it-monitor-pilot/channel-list-pilot-observer/approval.json'));if(process.getuid()!==config.observerUid||require('os').userInfo().username!=='postgres')throw Error('observer_identity');
 const end=Date.now()+8.5*3600000,read=n=>fs.existsSync(WORK+'/'+n)?JSON.parse(fs.readFileSync(WORK+'/'+n)):null;
 while(Date.now()<end){const f=read('PILOT-FINAL.json'),s=read('PILOT-STOPPED.json');if(f||s){fs.writeFileSync(WORK+'/INFORME-MUESTRAS.md',render(read('PILOT-APPROVAL.json'),read('PILOT-OBSERVATIONS.json'),f,s),{mode:0o600});console.log('PILOT_REPORT_WRITTEN');return;}await new Promise(r=>setTimeout(r,60000));}
 throw Error('pilot_report_wait_timeout');
}
module.exports={render};if(require.main===module)main().catch(()=>{console.error('PILOT_REPORT_PENDING_ADMIN_REVIEW');process.exitCode=1;});
