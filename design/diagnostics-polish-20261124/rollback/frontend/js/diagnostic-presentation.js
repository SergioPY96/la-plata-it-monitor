import {formatRecordingDate} from './recordings-presentation.js';
import {clockDifference,formatWallClock} from './clock-presentation.js';
const labels={normal:'Normal',issues:'Falla observada',partial:'Comprobación parcial',no_connection:'Falla observada',disabled:'Sin verificar',unverified:'Sin verificar'};
export function storedDiagnosticSummary(data,clock){
 const assessment=data?.assessment,stamp=data?.diagnostic?.observation;
 const usable=assessment?.fresh===true&&!!stamp?.observed_at&&stamp.complete===true&&stamp.configuration_matches===true;
 const state=usable?(assessment.state||'unverified'):'unverified',diagnostic=data?.diagnostic||{},components=assessment?.components||{};
 const communication=usable&&diagnostic.state==='normal'&&diagnostic.authenticated===true?'Autenticada':usable&&diagnostic.state==='no_connection'?'Sin comunicación':'No verificable';
 const channels=Array.isArray(data?.cameras)&&data.cameras.length?data.cameras:Array.isArray(diagnostic.channels)?diagnostic.channels:[];
 const counts={signal:0,no_video:0,unverified:0};for(const channel of channels){const value=usable&&channel.enabled!==false?(channel.signal?.state||channel.state):'unverified';if(['signal_present','normal'].includes(value))counts.signal++;else if(value==='no_video')counts.no_video++;else counts.unverified++;}
 const hdd=usable?(diagnostic.storage?.hdd_event_monitoring?.state==='error_confirmed'||diagnostic.storage?.state==='error'?'Falla':diagnostic.storage?.state==='normal'&&components.hdd?.state==='normal'?'Normal':'No verificable'):'No verificable';
 const validClock=clock?.state==='verified'&&clock.server_reference?.synchronized!==false&&Number.isFinite(Date.parse(clock.checked_at));
 const clockState=validClock?(clock.observed_level==='normal'?'Correcta':['critical','warning'].includes(clock.observed_level)?'Incorrecta':'No verificable'):'No verificable';
 return {state,label:labels[state]||'Sin verificar',fresh:usable,at:assessment?.checked_at||stamp?.observed_at||null,communication,hdd,cameras:channels.length?`${counts.signal} con señal · ${counts.no_video} sin señal · ${counts.unverified} no verificables`:'No verificable · sin canales informados',counts,clock:clockState,clockAt:clock?.checked_at||null,clockDetail:clock?`Reloj DVR: ${formatWallClock(clock.clock_wall_time,clock.dvr_time)} · Referencia Paraguay: ${formatWallClock(clock.reference_wall_time,clock.server_time)} · Diferencia: ${clockDifference(clock.difference_seconds)} · Comprobación: ${formatRecordingDate(clock.checked_at)}. Zona configurada: ${clock.zone?.configured||'No informada'}; esperada: ${clock.zone?.expected||'UTC-03:00'}. La zona y el reloj se evalúan por separado.`:'No verificable. Sin comprobación horaria guardada disponible en la actualización de alertas.',clockPending:validClock&&clock.observed_level!==clock.confirmed_level};
}
