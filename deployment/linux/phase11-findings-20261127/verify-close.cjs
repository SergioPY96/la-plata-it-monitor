// Analysis-only gate. Does not connect to anything or modify evidence.
const fs=require('fs');const f=process.argv[2];if(!f)throw Error('Supply observation EVIDENCIA.json');
const d=JSON.parse(fs.readFileSync(f));const end=Date.parse(d.windowEnd),closed=Date.parse(d.observerState?.closedAt),captured=Date.parse(d.capturedAt);
if(!Number.isFinite(end)||!Number.isFinite(closed)||!Number.isFinite(captured)||!d.completeByTime||captured<end||Date.parse(d.observedUntil)!==end||d.observerState?.completed!==true||closed<end||!d.samples?.some(x=>Date.parse(x.at)>=end)){
 console.error('PENDIENTE: ventana o cierre incompletos; no aprobar 24 horas');process.exitCode=2;
}else if(d.units?.['laplata-phase1-observe-20261126.timer']?.ActiveState!=='inactive'||d.units?.['laplata-phase1-observe-20261126.timer']?.UnitFileState!=='disabled'){
 console.error('REVISAR: el temporizador continúa activo después del cierre');process.exitCode=2;
}else{console.log('Window/close evidence present; review errors, gaps and performance before acceptance.');}
