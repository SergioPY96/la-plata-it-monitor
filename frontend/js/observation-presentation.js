export const observationLabels={normal:'Normal',issues:'Falla observada',partial:'Comprobación parcial',unverified:'Sin verificar',disabled:'Monitoreo deshabilitado',no_connection:'Sin comunicación'};
export function componentSummary(c){
 if(!c)return '';
 const s=c.signal||{};
 return 'Comunicación: '+({authenticated:'autenticada',no_connection:'sin comunicación',unverified:'sin verificar'}[c.communication?.state]||'sin verificar')+' · HDD: '+({normal:'normal',error:'falla observada',unverified:'sin verificar'}[c.hdd?.state]||'sin verificar')+' · Señal: '+(s.confirmed||0)+'/'+(s.total||0)+' confirmados · '+(s.no_video||0)+' sin señal · '+(s.unverified||0)+' no verificables';
}
