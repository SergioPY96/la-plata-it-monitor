const fs=require('fs'),p=require('path'),crypto=require('crypto'),assert=require('assert/strict'),root=process.cwd(),stage='deployment/linux/production-6538',json=f=>JSON.parse(fs.readFileSync(p.join(stage,f),'utf8').replace(/^\uFEFF/,'')),hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const live=json('evidence/ubuntu/LIVE-CLOCK.json'),rec=json('evidence/ubuntu/RECONCILIATION.json'),pkgHash=hash(p.join(stage,'package.zip')),exeHash=hash('artifacts/LaPlataITMonitor-6538.exe');
const report=`# Ajuste de alertas horarias — Etapa 6.5.38

Implementado y validado el **10/11/2026**, horario de Paraguay, en Ubuntu y Windows.

## Regla aplicada

| Condición observada | Resultado |
|---|---|
| Fecha del instante informado por el DVR, convertida a America/Asuncion, distinta de la fecha de referencia en Paraguay | Crítica, incluso con menos de una hora de diferencia |
| Misma fecha, diferencia absoluta mayor a 3.600 segundos | Crítica |
| Misma fecha, diferencia absoluta de hasta 3.600 segundos inclusive | Dentro del umbral; sin nueva alerta |
| Consulta fallida, NTP no válido, fecha/zona ilegible o medición no confiable | No verificable; no declara recuperación |

Se conserva la frecuencia persistente de **900 segundos**, la confirmación con **dos lecturas consecutivas** y la recuperación después de **dos lecturas normales consecutivas**. Una lectura fallida interrumpe la secuencia. No se generan nuevas advertencias de 30 segundos o 2 minutos.

La comparación utiliza el instante obtenido del endpoint de hora y su desplazamiento explícito, o su zona interpretada si no existe desplazamiento. Ambas fechas se convierten a **America/Asuncion**, sin depender de la zona local de Windows o Ubuntu. Los perfiles que corrigen marcas locales-Z de las búsquedas de grabaciones permanecen independientes: no alteran arbitrariamente el reloj ISAPI. Se conservan la hora y zona originales para explicar equipos que declaran desplazamientos incorrectos.

No se incorporó ninguna operación de escritura ISAPI. **El monitor detecta y notifica; no corrige ningún DVR.**

## Alertas anteriores e historial

La política queda identificada como \`paraguay-date-3600-v2\`. Las rachas de la política anterior no se utilizan para confirmar la nueva regla con una sola lectura.

Se reevaluaron las dos últimas lecturas reales de los ocho DVR habilitados. Se exigieron: destino coincidente, ambas verificables, referencia NTP válida, separación máxima de 22,5 minutos y última lectura reciente. La conciliación fue transaccional e idempotente, usando los permisos SQL runtime existentes y sin nuevas consultas al DVR.

Las alertas que dejan de cumplir el criterio se resuelven con evento administrativo de recuperación, referencia a las comprobaciones originales y notificación por el mecanismo existente. Las alertas sin evidencia suficiente quedan para la recuperación natural de dos lecturas válidas. **Los checks históricos no se modifican, no se crean mediciones artificiales y no se elimina el historial.** La igualdad del contenido de los checks se comprobó antes y después.

En esta instalación **ninguna de las tres alertas previas dejó de cumplir la regla**; por tanto, no se cerraron alertas válidas. Resultado leído por HTTPS alrededor de las **09:24 del 10/11/2026**:

| Sucursal | Resultado | Motivo |
|---|---|---|
| 01 | No verificable | Monitoreo continúa deshabilitado |
| 02, 03, 08, 61 y 65 | Dentro del umbral | Diferencias de aproximadamente 0–2 segundos |
| 04 y 26 | Crítica confirmada | Desfase de aproximadamente −11 horas; en esa lectura la fecha normalizada a Paraguay era la del día anterior |
| 05 | Crítica confirmada | Misma fecha; aproximadamente +90 minutos |

Los DVR 04/26 declaran \`+08:00\`; el 05 declara \`−04:30\`. No se sustituyeron esos datos por una zona supuesta ni se ajustaron sus configuraciones. Los perfiles de grabaciones y las credenciales permanecen intactos.

## Archivos de aplicación modificados

- \`backend/src/diagnostics/clock.js\`: evaluación por fecha paraguaya y umbral estricto de una hora, versión de política, presentación y confirmación.
- \`backend/src/diagnostics/clock-store.js\`: persistencia de motivos y conciliación conservadora de alertas anteriores.
- \`frontend/js/clock-presentation.js\`: motivos visibles por fecha u hora incorrecta.
- \`frontend/index.html\`: explicación de la regla y de los estados.
- \`backend/test/clock.test.js\`, \`backend/test/clock.integration.test.js\` y \`desktop/test/clock.test.js\`: pruebas de límites, fechas, zonas, recuperación, conciliación y presentación.
- \`backend/scripts/verify-client-provenance.cjs\`: reconocimiento de esta actualización autorizada.

En esta carpeta quedan copia anterior de los archivos, scripts de pruebas/despliegue/reversión, manifiestos, paquete y evidencias. **No se requieren migraciones:** las 17 existentes conservan sus hashes y no se ejecutaron migraciones en Ubuntu.

## Pruebas

| Prueba | Resultado |
|---|---|
| Backend completo con PostgreSQL temporal independiente | **536 aprobadas**, 0 fallidas, 0 omitidas |
| Frontend y flujos de navegador existentes | **171 aprobadas**, 0 fallidas, 0 omitidas |
| Grupo dirigido fecha/hora, PostgreSQL y presentación | **27 aprobadas** |
| Ubuntu 24 / Node 24 / PostgreSQL 16, red privada y DVR simulados | **41 aprobadas**, 0 fallidas, 0 omitidas; entorno temporal limpiado |
| Cliente Tauri real contra HTTPS Ubuntu | **9 comprobaciones aprobadas**, sin errores JavaScript ni diagnósticos iniciados desde el cliente |
| API HTTPS real | **6 comprobaciones aprobadas**, NTP válido, 9 DVR registrados y 8 habilitados |

Los grupos dirigidos se superponen con la regresión; no se suman como casos únicos. Se probaron ±3.600 segundos inclusive y ±3.600,001 segundos, medianoche de Paraguay frente a medianoche UTC, cambios de día/mes/año, offsets explícitos, IANA/POSIX, datos desconocidos, fallos de consulta, interrupción de rachas, dos lecturas para recuperación, idempotencia de la conciliación y preservación de checks/notificaciones. La prueba integral de registro y reemplazo existente también aprobó.

La validación nativa de Ubuntu usa PrivateNetwork, PostgreSQL temporal, dispositivos ficticios, límites de recursos y secretos del host inaccesibles. No contactó DVR reales. La validación Windows consultó datos guardados; el programador real continuó sus tareas previamente autorizadas, sin adelantar rondas ni habilitar dispositivos nuevos.

Evidencias: \`evidence/regression.log\`, \`focused-final.log\`, \`ubuntu/native-tests.tap\`, \`ubuntu/NATIVE.json\`, \`native-results.json\`, \`new-clock-policy.png\`, \`ubuntu/LIVE-CLOCK.json\`, \`ubuntu/RECONCILIATION.json\` y \`ubuntu/CLOCK-SCHEDULE.json\`.

## Ubuntu y Windows

Release Ubuntu: **20261110T122337Z-5c2c5f1d**. Servicio, red propia, guardián y temporizador de respaldo verificados activos/habilitados. HTTPS valida su certificado y PostgreSQL está disponible. Se conserva el estado de habilitación global, por sucursal y por dispositivo; las fechas de próxima consulta no se reinicializaron.

Se verificaron integridad, controles de arranque, límites systemd existentes, reglas ajenas a la aplicación, configuración PostgreSQL/Nginx/SSH y conservación de respaldos. Se completó un respaldo cifrado antes del cambio. No se modificaron credenciales, firewall, zonas, NTP ni configuraciones de los DVR, y no se hizo push.

Paquete: \`package.zip\`, 887 archivos de manifiesto, sin secretos ni frontend, SHA-256 **${pkgHash}**. El primer ZIP con separadores Windows fue rechazado antes de cualquier cambio de servicio; se generó un ZIP portable con rutas POSIX y pasó las validaciones originales, sin debilitarlas. El intento rechazado queda separado para auditoría.

Cliente: \`artifacts/LaPlataITMonitor-6538.exe\`, SHA-256 **${exeHash}**. Tauri con recursos incorporados y política de producción, compilación debug. El ejecutable anterior se conserva; el acceso directo fue actualizado y se abrió la ventana nueva. Se validaron HTTPS real, lectura de panel/alertas/grabaciones, actualización periódica y conservación del acceso administrativo mediante el mecanismo existente, sin solicitar nueva clave.

## Verificación y reversión

Para verificar en Ubuntu, sin iniciar diagnósticos adicionales:

\`\`\`bash
sudo python3 /home/lpsupp/production-6538-upload/server.py final
sudo node /home/lpsupp/production-6538-upload/server-api.cjs
systemctl is-active la-plata-it-monitor-pilot.service
\`\`\`

En Windows, abrir el acceso directo y entrar en **Alertas → Fecha y hora de los DVR**. La tabla explica fecha incorrecta o desfase mayor a una hora; Grabaciones conserva el aviso de desfase confirmado. La tabla no representa una lectura en vivo: muestra la fecha de la última comprobación almacenada.

Reversión de código preparada, **no ejecutada**:

\`\`\`bash
sudo python3 /home/lpsupp/production-6538-upload/server.py rollback
\`\`\`

La reversión detiene únicamente el monitor, restaura su release/autorización anterior y verifica salud. No elimina schema, checks, incidencias ni respaldos. Conserva los eventos de conciliación; volver al código anterior vuelve a aplicar sus umbrales anteriores y puede generar alertas nuevamente tras la confirmación correspondiente. En Windows puede restaurarse el acceso directo conservado o abrirse el ejecutable 6537.

No quedan bloqueos para este ajuste. La corrección de zonas o relojes de los DVR, si Soporte decide realizarla, requiere una actuación separada: esta aplicación continúa siendo exclusivamente de detección y notificación.
`;
fs.writeFileSync(p.join(stage,'INFORME.md'),report);
const proof=json('SOURCE-CHANGES.json');for(const e of proof.files)assert.equal(hash(e.file),e.sha256);const m=json('package/MANIFEST.json');for(const e of m.files){assert.equal(hash(p.join(stage,'package',e.file)),e.sha256);if(e.file.startsWith('release/backend/src/')||e.file.startsWith('release/database/migrations/'))assert.equal(hash(e.file.slice(8)),e.sha256);}
assert.equal(json('evidence/native-results.json').passed,9);assert.equal(json('evidence/ubuntu/NATIVE.json').totals.pass,41);assert.equal(json('evidence/ubuntu/FINAL.json').guardOk,true);assert.equal(rec.historicalChecksUnchanged,true);assert.ok(json('evidence/ubuntu/CLOCK-SCHEDULE.json').filter(r=>r.last_attempt_at).every(r=>r.interval_seconds===900));
const files=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=p.join(dir,e.name);if(e.isDirectory()){if(!['package','baseline'].includes(e.name))walk(f);}else if(e.name!=='INTEGRITY.json')files.push({file:p.relative(stage,f).split(p.sep).join('/'),sha256:hash(f)});}}walk(stage);fs.writeFileSync(p.join(stage,'INTEGRITY.json'),JSON.stringify({stage:'6.5.38',policy:'paraguay-date-3600-v2',files,packageSha256:pkgHash,executable:{file:'artifacts/LaPlataITMonitor-6538.exe',sha256:exeHash},backend:536,desktop:171,ubuntu:41,nativeWindows:9,activeClockIncidents:live.active_clock_incidents.length,closedPriorIncidents:rec.results.filter(r=>r.resolved).length},null,2));
console.log(JSON.stringify({verified:true,backend:536,desktop:171,ubuntu:41,nativeWindows:9,activeClockIncidents:live.active_clock_incidents.length,packageSha256:pkgHash}));
