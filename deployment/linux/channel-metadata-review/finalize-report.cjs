const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dir=__dirname,root=path.resolve(dir,'../../..'),read=n=>JSON.parse(fs.readFileSync(path.join(dir,n),'utf8').replace(/^\uFEFF/,'')),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const native=read('NATIVE.json'),applied=read('APPLIED.json'),before=read('BEFORE.json'),after=read('AFTER-CYCLES.json'),prior=read('PROMOTION-BEFORE.json'),windows=read('WINDOWS-NATIVE-LIVE.json'),progress=read('CYCLE-PROGRESS.json'),service=read('FINAL-SERVICE.json');
if(!native.passed||native.totals.fail||!applied.health.ready||!applied.health.tlsVerified||!windows.native||!windows.https||windows.unexpectedWrites||!service.healthy)throw Error('Incomplete final evidence');
const old=JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/channel-compatibility-study/EVIDENCIA.json'))).rows.filter(r=>r.branch),byBranch=new Map(after.rows.map(r=>[r.branch,r])),beforeByBranch=new Map(before.rows.map(r=>[r.branch,r]));
const auditUnknown=[];for(const r of old)for(const c of r.channels.filter(c=>c.state==='unverified')){const next=byBranch.get(r.branch)?.channels.find(n=>n.number===c.number);auditUnknown.push({branch:r.branch,number:c.number,state:next?.state||'observation_missing',reason:next?.legacy_metadata?.reason||null});}
const changes=[];for(const r of before.rows)for(const c of r.channels){const next=byBranch.get(r.branch)?.channels.find(n=>n.number===c.number);if(next?.state!==c.state)changes.push({branch:r.branch,number:c.number,before:c.state,after:next?.state||'observation_missing'});}
const originalRemaining=auditUnknown.filter(c=>c.state==='unverified').length,originalMissing=auditUnknown.filter(c=>c.state==='observation_missing').length;
const allCycles=progress.at(-1).new_checks===progress.at(-1).dvrs;
const comparison={auditUnknownCount:68,before:before.counts,after:after.counts,metadataChannels:after.metadataChannels,unknownReasons:after.unknownReasons,originalRemaining,originalMissing,auditUnknown,changes,allCycles,progress:progress.at(-1),noParserReclassification:true};
fs.writeFileSync(path.join(dir,'COMPARACION.json'),JSON.stringify(comparison,null,2)+'\n');
const totals=n=>{const b=fs.readFileSync(path.join(dir,n));const s=b.toString(b[0]===255&&b[1]===254?'utf16le':'utf8').replaceAll('\r\n','\n');const matches=[...s.matchAll(/^# (tests|pass|fail|skipped) (\d+)$/gm)];return Object.fromEntries(matches.map(m=>[m[1],Number(m[2])]));};
const backend=totals('backend-serial-final.log'),desktop=totals('desktop-deployment-final.log');if(backend.fail!==0||desktop.fail!==0||backend.pass!==427||desktop.pass!==190)throw Error('Failed or unreadable full test suite');
const oldCheckCount=service.historicalChecksPreserved;
const text=`# Despliegue de metadatos ISAPI — 18/11/2026

Backend **${applied.deployment.stage}**, release **${applied.deployment.id}**, revisión ${applied.deployment.revision}. Windows: **LaPlataITMonitor-channel-metadata-r1.exe**; acceso directo actualizado y cliente anterior conservado. Publicación backend: ${applied.at} (UTC; 13:44 de Paraguay).

## Validaciones

| Comprobación | Resultado |
| --- | --- |
| Ubuntu 24.04 / Node.js 24 / PostgreSQL 16 aislado | ${native.totals.pass} aprobadas, cero fallidas/omitidas; red privada y cluster temporal eliminado. |
| Backend completo final | ${backend.pass} aprobadas, cero fallidas; ${backend.skipped} integraciones condicionales omitidas en esta ejecución. |
| Escritorio completo | ${desktop.pass} aprobadas, cero fallidas; ${desktop.skipped} condicionales omitidas. |
| Control de promoción | 3 pruebas: alcance exacto, rechazo de recibo nativo inválido y respaldo obligatorio. |
| Tauri real antes de publicación | Metadatos simulados en respuestas GET, manteniendo estados independientes; sin escrituras ni tráfico directo a DVR. |
| Tauri real después de publicación | HTTPS validado por Windows, autorización protegida recuperada sin clave manual; Dispositivos, Sucursales y Alertas consultables. Nuevos metadatos reales comprobados. |
| HTTPS / PostgreSQL / guardián / programador | Salud satisfactoria; temporizadores y seguridad conservados. |
| Migraciones / intervalos / DVR | Cero migraciones y cero cambios de intervalos o configuraciones de DVR. |

El primer ensayo nativo falló por un fixture XML K1 omitido del paquete de pruebas. Se incluyó el archivo exacto y se repitió toda la batería (sin cambiar el parser ni las expectativas). La primera automatización Tauri necesitó la CA pública verificada en su proceso Node; no se desactivó TLS. Se corrigió también una carrera del script al seleccionar el dispositivo antes de terminar la carga. Una ejecución backend paralela falló en una prueba existente con presupuesto de 55 ms: pasó aislada (10/10) y en la suite completa secuencial, sin alterar código ni plazos. Se conservan los registros de estos intentos.

## Lecturas naturales y comparación

La auditoría anterior registró 68 canales no verificables en 25 DVR. Justo antes de publicar ya había **${before.counts.unverified}**: los canales 02 y 04 de sucursal 28 habían pasado a no verificables antes de esta actualización (AUDIT-TO-BEFORE.json).

| Estado de señal en últimos diagnósticos | Antes de publicar | Después |
| --- | ---: | ---: |
| Con señal | ${before.counts.signal_present||0} | ${after.counts.signal_present||0} |
| Sin señal | ${before.counts.no_video||0} | ${after.counts.no_video||0} |
| No verificable | ${before.counts.unverified||0} | ${after.counts.unverified||0} |

Captura posterior: ${after.at}. ${progress.at(-1).new_checks}/${progress.at(-1).dvrs} DVR con comprobación posterior al despliegue. ${allCycles?'Todos completaron al menos un ciclo natural.':'No todos completaron un ciclo; revisar pendientes en CYCLE-PROGRESS.json.'} **${after.metadataChannels} canales con metadatos legacy guardados**. De los 68 originales, ${originalRemaining} siguen no verificables; ${originalMissing} no tienen observación comparable en la captura final. Las variaciones reales por canal se enumeran en COMPARACION.json; no se atribuyen al parser sin evidencia.

En la ventana final, 48 canales reportan PAL y 18 variantes 1080P Lite que esta etapa no incorpora como evidencia de señal. Los cuatro canales de sucursal 28 no aportan estos metadatos. Los 66 indicadores legacy de habilitación son verdaderos, lo que no prueba señal. Causas entre canales actualmente desconocidos con metadatos: ${JSON.stringify(after.unknownReasons)}. Los motivos describen la respuesta recibida (resolución ausente, vacía, no validada o tipo no interpretable). Un indicador habilitado/deshabilitado o una resolución configurada no confirma cámara instalada, señal, canal libre ni grabación. El parser conserva exactamente las mismas reglas de clasificación de señal; ninguna respuesta se convierte en incidencia por añadir metadatos.

No se adelantaron ciclos, no se llamaron diagnósticos manuales en producción ni se abrieron nuevos endpoints. Las pruebas de caché verificaron el mismo número de llamadas: dos solicitudes en el caso caliente simulado (canales y HDD); identidad y compatibilidad mantienen sus vencimientos. No se presenta este cambio explicativo como una reducción adicional de operaciones.

## Respaldo, configuración e historial

Respaldo cifrado previo: \`${prior.backup.file}\`.

SHA-256: \`${prior.backup.sha256}\`.

Release anterior conservado: \`${prior.deployment.id}\`. La promoción validó manifiestos, hashes de los tres módulos y recibo de ensayo nativo, manteniendo las herramientas 6.5.18, atestaciones y políticas existentes. La reversión automática quedó disponible ante fallos de inicio o salud; no fue necesaria. La integridad del respaldo se verificó; esto no se presenta como una nueva restauración del respaldo operativo.

Se conservaron 63 DVR, 304 canales y las configuraciones existentes: tres DVR a 300 s, 60 DVR a 900 s, una computadora a 900 s, relojes a 300 s y grabaciones a 3600 s. El esquema sigue en 019. Los checks aumentaron de ${before.totals.checks} a ${after.totals.checks}; preservación de todos los IDs anteriores al corte verificada: **${oldCheckCount}**. Incidencias: ${before.totals.incidents} → ${after.totals.incidents}; activas ${before.totals.active_incidents} → ${after.totals.active_incidents}; resueltas ${before.totals.resolved_incidents} → ${after.totals.resolved_incidents}. Los cambios automáticos legítimos permanecen en su historial; no se cerraron manualmente incidencias ni se reescribieron resultados.

Los metadatos se añaden solo a nuevos checks.details. No se copiaron claves de DVR ni secretos al cliente/repositorio; no se modificaron credenciales, .env, Nginx, nftables, servicios ajenos ni DVR. No hubo push.

## Recuperación

Si aparece una regresión y el baseline no cambió, ejecutar en Ubuntu con autorización administrativa:

\`\`\`bash
sudo node -e 'require("/var/lib/la-plata-it-monitor-pilot/channel-metadata-validation/promote.cjs").rollback("ROLLBACK_CHANNEL_METADATA").then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error("Reversion no completada: revisar monitor sin forzar controles");process.exitCode=1})'
\`\`\`

Restituir en Windows el acceso directo conservado en \`La Plata IT Monitor.before-metadata.lnk\`, que apunta al ejecutable anterior. No borrar metadatos nuevos ni restaurar la base operativa para revertir este cambio aditivo. Si cambió la versión o configuración posterior, revisar antes de ejecutar la reversión y no omitir validaciones.

## Evidencia

NATIVE.json/NATIVE.tap, APPLIED.json, PROMOTION-BEFORE.json, BEFORE.json, AFTER-CYCLES.json, CYCLE-PROGRESS.json, FINAL-SERVICE.json, COMPARACION.json, suites finales, WINDOWS-NATIVE-FIXTURE.json, WINDOWS-NATIVE-LIVE.json, capturas reales y SHORTCUT.json. Los perfiles temporales bloqueables se conservan; no se forzó su eliminación. Los clusters temporales Ubuntu de ambas ejecuciones se detuvieron y eliminaron al terminar.
`;
fs.writeFileSync(path.join(dir,'DESPLIEGUE.md'),text);
const files=[];for(const n of fs.readdirSync(dir)){const p=path.join(dir,n);if(fs.statSync(p).isFile()&&n!=='DEPLOYMENT-SHA256.json')files.push({file:n,sha256:hash(fs.readFileSync(p))});}for(const n of ['LaPlataITMonitor-channel-metadata-r1.exe','LaPlataITMonitor-channel-metadata-r1-setup.exe'])files.push({file:'artifacts/'+n,sha256:hash(fs.readFileSync(path.join(root,'artifacts',n)))});
fs.writeFileSync(path.join(dir,'DEPLOYMENT-SHA256.json'),JSON.stringify({deployment:applied.deployment.id,files},null,2)+'\n');
console.log(JSON.stringify({release:applied.deployment.id,before:before.counts,after:after.counts,originalRemaining,metadataChannels:after.metadataChannels,allCycles,report:'DESPLIEGUE.md'}));
