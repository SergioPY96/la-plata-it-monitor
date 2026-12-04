const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dir=__dirname,s=JSON.parse(fs.readFileSync(path.join(dir,'STATUS.json')));
const fmt=t=>new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium',hour12:false}).format(new Date(t));
const rows=s.pilotExecutions||[], targets=['5','11'].map(id=>{
 const r=rows.filter(x=>x.id===id).sort((a,b)=>Date.parse(a.claimed_at)-Date.parse(b.claimed_at));
 return {deviceId:Number(id),branch:id==='5'?'01':'03',intervalSeconds:s.targets.find(x=>x.id===id)?.interval,executions:r.length,real:r.filter(x=>x.real_device_query).length,completed:r.filter(x=>x.outcome==='completed').length,claimGapsSeconds:r.slice(1).map((x,i)=>(Date.parse(x.claimed_at)-Date.parse(r[i].claimed_at))/1000),rows:r};
});
const result={recordedAt:s.at,release:'20261201T114325Z-99deeb1d',backendVersion:'6.5.42-pilot-cas-backup-stream-20261130-r4',schema:20,phase:s.state.phase,startUtc:new Date(s.state.start).toISOString(),endUtc:new Date(s.state.end).toISOString(),startParaguay:fmt(s.state.start)+'.767 -03:00',endParaguay:fmt(s.state.end)+'.767 -03:00',automaticObserver:true,rollback:'individual If-Match; preserve foreign versions and notify locally',otherConfigurationUnchanged:s.otherConfigurationUnchanged,guardianOk:s.guard.ok,targets,metrics:s.metrics,lastObservation:s.samples.filter(x=>x.metrics).slice(-1)[0],operatorRequired:s.operatorRequired||null,full24HoursComplete:false};
fs.writeFileSync(path.join(dir,'RESULTADO.json'),JSON.stringify(result,null,2)+'\n');
const csv=['sucursal;device_id;programada_utc;reclamada_utc;inicio_utc;fin_utc;retraso_ms;duracion_ms;resultado;consulta_real'];
for(const t of targets)for(const r of t.rows)csv.push([t.branch,t.deviceId,r.scheduled_at,r.claimed_at,r.started_at,r.finished_at,r.scheduler_delay_ms,r.duration_ms,r.outcome,r.real_device_query].join(';'));
fs.writeFileSync(path.join(dir,'EJECUCIONES-INICIALES.csv'),csv.join('\n')+'\n');
const m=s.metrics, sample=result.lastObservation?.metrics;
const table=targets.map(t=>`| ${t.branch} | ${t.deviceId} | ${t.intervalSeconds} s | ${t.completed}/${t.executions} | ${t.claimGapsSeconds.map(x=>x.toFixed(3)).join(', ')||'Todavía sin segundo ciclo'} |`).join('\n');
const report=`# Piloto de cinco minutos — sucursales 01 y 03

Estado al ${fmt(s.at)} (Paraguay, UTC−03:00): **${s.state.phase}**. Activación autorizada y ejecutada; la ventana completa de 24 horas todavía no terminó. No se habilitaron sondeos de 60 segundos.

## Ventana y alcance

- Inicio real: **${result.startParaguay}** (${result.startUtc}).
- Cierre nominal: **${result.endParaguay}** (${result.endUtc}). El temporizador evalúa cada minuto; la reversión comienza en el primer tick posterior al cierre, normalmente hasta 60 segundos después, más la duración de las solicitudes.
- Únicamente diagnóstico general de DVR ID 5 (01) e ID 11 (03): 900 → 300 segundos. Comunicación, cámaras y HDD comparten el diagnóstico existente.
- Comparación íntegra de las configuraciones: otros 61 DVR y equipo TCP, habilitaciones, métodos, grabaciones y relojes conservados: **${s.otherConfigurationUnchanged}**. No se modificaron incidencias, su historial, DVR ni Windows r5. Las comprobaciones normales continúan registrando resultados e incidencias según sus reglas existentes.
- Backend conservado: ${result.backendVersion}, release ${result.release}, esquema 020. Sin despliegue nuevo ni migraciones.

## Verificaciones anteriores al cambio

PREFLIGHT.json confirmó autorización administrativa HTTPS, guardián, rol SQL de lectura, recursos, release e integridad del observador. SANDBOX-VERIFIED.json contiene dos pruebas nativas bajo las mismas propiedades de seguridad/recursos de la unidad instalada: lectura HTTPS/SQL y rechazo 412 de versiones obsoletas para ambos DVR. Cero escrituras exitosas en esas pruebas, sin diagnósticos manuales.

Se reutilizaron las 60 pruebas nativas del observador aprobadas el 30/11 (reinicios, PostgreSQL, conflictos y reversión individual) y su código verificado por manifiesto; no se presentan como ejecutadas nuevamente hoy. En producción no se simuló un conflicto ni se forzó un ciclo de reversión.

Respaldo vigente verificado por SHA-256: /var/backups/la-plata-it-monitor-pilot/20261201T114048745Z-91db1f0b.dump.cms, 103412828 bytes, creado hoy 08:40:48–08:41:52. SHA-256: 5a88cd6c0caf47803f4a6456487a9fd70982b77a0d6be8525ebaaa97a0140170. No se generó otro respaldo ni se restauró ese archivo nuevo durante esta activación. La evidencia previa de restauración completa corresponde al respaldo del 30/11: 33 tablas, 1679910 registros, dos restauraciones aisladas sin truncamientos; véase ../backup-stream-production-20261130/INFORME.md.

## Activación protegida

La CLI original persistió estado, claves de idempotencia y ventana antes de habilitar el temporizador y antes del primer cambio condicional. Se comprobó que el temporizador estuviera activo/habilitado. Los dos cambios usan If-Match; se guardaron testigos de versión para la reversión. No se modificaron PLAN.json, INTEGRITY.json, el código del observador ni sus umbrales.

Se respetó next_due_at existente, coordinando el inicio con los vencimientos próximos; no se editaron agendas mediante SQL. ACTIVATION-RESULT.json conserva salida 0 y confirmación de la activación.

## Primeros resultados reales

| Sucursal | ID | Intervalo actual | Ejecuciones completadas/observadas | Separación real entre reclamaciones |
|---|---:|---:|---:|---|
${table}

EJECUCIONES-INICIALES.csv diferencia hora programada, reclamación, inicio y final. El retraso del programador no se confunde con duración de ejecución.

Desde la activación hasta el corte de evidencia: p95 de retraso ${m.schedulerP95Ms?.toFixed(3)} ms, máximo ${m.schedulerMaxMs?.toFixed(3)} ms; p95 de duración global ${m.executionP95Ms?.toFixed(3)} ms. Cola pendiente ${m.pending}; conexiones PostgreSQL ${m.connections}; duplicados ${m.duplicateResults}; leases vencidos sin recuperar ${m.unrecoveredExpiredLeases}. Son métricas iniciales, no una conclusión de capacidad a 24 horas.

Última muestra automática: guardián/HTTPS/PostgreSQL ${sample?.guardianOk}/${sample?.httpsOk}/${sample?.databaseOk}; RAM backend ${sample?.memoryBytes} bytes; CPU ${sample?.cpuFractionOfCore} de un núcleo. Al iniciar, la muestra sin ejecuciones todavía no tenía percentiles: quedó identificada como observación incompleta, sin inventar ceros; las muestras posteriores normalizaron ese estado. Se exige mínimo de 20 diagnósticos por equipo antes de juzgar p95 y tasa de timeouts por DVR.

## Vigilancia y reversión

Unidad: la-plata-monitor-pilot-0103-observer.timer, habilitada, persistente y con tick por minuto. El servicio es oneshot: inactive/dead entre ticks es normal. El backend permanece activo. La vigilancia no depende de SSH ni de Windows.

Umbrales protegidos: p95 cola ≤5 s; máximo ≤30 s, crítico >60 s; pendientes ≤10; conexiones ≤8; duplicados y leases abandonados 0; cadencia de reloj ≤450 s; RAM backend ≤384 MiB; CPU ≤0,15 de un núcleo. P95 individual ≤min(2000 ms, 1,25×baseline), con mínimo de 20 observaciones. Timeouts >2% requieren al menos dos eventos y muestra suficiente. Tres incumplimientos suaves o fallo crítico solicitan reversión. Huecos >90 s quedan como falta de evidencia.

Al finalizar o ante degradación, la API restaura cada DVR 300 → 900 con If-Match y su clave original. Un 412 conserva el cambio ajeno, detiene la reversión de ese DVR y registra conflicto; no adopta una nueva versión para sobrescribirlo. Si PostgreSQL/HTTPS están indisponibles no puede garantizarse escritura inmediata: conserva rollback pendiente/reintentos acotados y exige intervención al agotarlos.

Estado y métricas: /var/lib/la-plata-it-monitor-pilot/observer-0103/STATE.json y metrics.jsonl. Aviso local: OPERATOR-REQUIRED.json en ese directorio y journal de la unidad; no existe entrega externa de notificaciones configurada. El usuario solicitante es el responsable indicado en la autorización. Mantener la revisión de esos avisos.

Comandos de consulta, sin activar nada:

\`\`\`bash
sudo systemctl status la-plata-monitor-pilot-0103-observer.timer --no-pager
sudo journalctl -u la-plata-monitor-pilot-0103-observer.service --since '2026-12-01 09:30:00' --no-pager
sudo cat /var/lib/la-plata-it-monitor-pilot/observer-0103/STATE.json
\`\`\`

No repetir --activate, editar STATE.json, borrar testigos ni cambiar APPROVAL.json durante la observación. Una revocación deliberada de la aprobación causa reversión mediante el mecanismo original; no restaurar una base antigua para revertir intervalos.

## Incidencias y límites de esta entrega

El ayudante local de auditoría PA-STATUS-02 falló al interpretar un agregado SQL vacío antes del primer ciclo. Se corrigió exclusivamente el lector local para tratarlo como lista vacía; PA-STATUS-03 y posteriores aprobaron. No afectó al observador ni se reinició el piloto. Se conserva la evidencia del error.

Esta entrega acredita inicio y comprobaciones iniciales. El cierre, la reversión real de fin de ventana y el análisis completo deben verificarse después del horario previsto. No se declara todavía satisfactorio el piloto de 24 horas ni se amplía a otras sucursales.
`;
fs.writeFileSync(path.join(dir,'INFORME.md'),report);
const entries=fs.readdirSync(dir).filter(n=>n!=='SHA256SUMS'&&fs.statSync(path.join(dir,n)).isFile()).sort().map(n=>crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,n))).digest('hex')+'  '+n);
fs.writeFileSync(path.join(dir,'SHA256SUMS'),entries.join('\n')+'\n');
console.log(JSON.stringify({phase:result.phase,start:result.startParaguay,end:result.endParaguay,targets:targets.map(({rows,...r})=>r),other:s.otherConfigurationUnchanged,guard:s.guard.ok}));
