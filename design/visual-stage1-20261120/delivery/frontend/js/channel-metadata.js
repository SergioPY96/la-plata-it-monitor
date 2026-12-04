const reasons={resolution_missing:'El DVR no incluyó resDesc',resolution_empty:'Resolución reportada vacía',resolution_invalid_type:'Formato del campo de resolución no interpretable',resolution_not_validated:'Formato de resolución aún no validado como evidencia de señal',validated_signal_format:'Formato validado como evidencia de señal',explicit_no_video:'Pérdida de video reportada explícitamente'};
export function channelMetadataText(channel){
 const m=channel?.legacy_metadata;
 if(!m||m.version!==1||m.source!=='video_inputs')return 'Sin metadatos originales guardados para esta observación';
 const text=v=>typeof v==='string'&&v.length<=96&&!/[\x00-\x1f\x7f]/.test(v)?v:null;
 const parts=[reasons[m.reason]||'Interpretación no disponible'];
 if(text(m.res_desc)!==null)parts.push('resDesc reportado: '+(m.res_desc||'(vacío)'));
 if(text(m.video_format)!==null)parts.push('Formato configurado: '+m.video_format);
 parts.push(m.video_input_enabled===true?'Habilitado según el DVR':m.video_input_enabled===false?'Deshabilitado según el DVR':'Habilitación no informada o no interpretable');
 parts.push('Habilitación y configuración no prueban señal, cámara instalada, canal libre ni grabación');
 return parts.join(' · ');
}
