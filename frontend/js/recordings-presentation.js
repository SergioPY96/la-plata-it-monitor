const dateFormatter=new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
export function formatRecordingDate(value){
  // Never infer the timezone of a DVR/DB timestamp from the Windows timezone.
  if(typeof value!=='string'||!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value))return 'No informado';
  const date=new Date(value);if(!Number.isFinite(date.getTime()))return 'No informado';
  const parts=Object.fromEntries(dateFormatter.formatToParts(date).map(({type,value})=>[type,value]));
  return parts.day+'/'+parts.month+'/'+parts.year+' '+parts.hour+':'+parts.minute+':'+parts.second;
}
export function recordingPresentation(channel,finished){
  const found=!!finished&&channel.state==='found';
  const error=channel.category&&channel.category!=='normal';
  const confirmed=found&&channel.latest_verified===true&&!error;
  const missing=!!finished&&channel.state==='not_found'&&channel.search_complete!==false&&!error;
  const legacyFound=found&&channel.latest_verified===undefined&&!error;
  return {found,confirmed,missing,unverified:!confirmed&&!missing&&!legacyFound,
    partialHistory:confirmed&&channel.search_complete===false,
    label:finished&&error&&channel.state==='unverified'?'Verificación fallida':missing&&channel.recording_health?.mode==='motion'?'Sin segmentos en el período (modo movimiento)':confirmed?'Última grabación confirmada':missing?'Sin grabaciones encontradas':legacyFound?'Grabación encontrada':'Sin verificar',
    tone:confirmed?'confirmed':missing||legacyFound?'neutral':'unverified'};
}