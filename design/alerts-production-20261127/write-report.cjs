const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict');
const read=f=>JSON.parse(fs.readFileSync(__dirname+'/'+f,'utf8').replace(/^\uFEFF/,''));
const before=read('BEFORE.json'),build=read('BUILD.json'),candidate=read('CANDIDATE-VALIDATION.json'),validation=read('SHORTCUT-VALIDATION.json'),final=read('FINAL-STATE.json');
assert.equal(final.Build,build.build);assert.equal(final.NormalLaunch,true);assert.equal(validation.signalEvidenceValidated,true);assert.equal(validation.cleanupComplete,true);
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
assert.equal(hash(before.Executable),before.ExecutableSHA256.toLowerCase());assert.equal(hash(build.executable),build.sha256);
const initial=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../deployment/linux/camera-signal-audit-20261127/EVIDENCIA.json'),'utf8'));
assert.deepEqual(validation.evidenceResult.originalIncidentIds.slice().sort(),initial.incidents.map(i=>String(i.id)).sort());
const rawLog=fs.readFileSync(__dirname+'/client-full.log'),log=rawLog.toString(rawLog[0]===255&&rawLog[1]===254?'utf16le':'utf8');assert.ok(/# pass 251\s/.test(log),'Client approvals missing');assert.ok(/# fail 0\s/.test(log),'Client failures found');assert.match(fs.readFileSync(__dirname+'/rust-tests.log','utf8'),/6 passed; 0 failed/);
const e=validation.evidenceResult,backup=path.join(__dirname,'rollback');
const report=`# Producción Windows r5 — Alertas por evidencia

## Resultado

Cliente actualizado de **${before.Build}** a **${build.build}**, abierto desde el acceso directo habitual. Fecha de apertura final: **${final.At} UTC** (Paraguay UTC−03:00).

| Elemento | Valor |
|---|---|
| Ejecutable | \`${path.resolve(build.executable)}\` |
| Acceso directo | \`${before.Shortcut}\` |
| SHA-256 r4 | \`${before.ExecutableSHA256}\` |
| SHA-256 r5 | \`${build.sha256}\` |
| Identidad | \`com.laplata.itmonitor\` |
| Versión interna Tauri conservada | 0.1.0; revisión de entrega ${build.build} |
| Perfil y DPAPI | Conservados; hashes de autorización sin cambios |

## Comprobaciones

- **255 pruebas del cliente: 251 aprobadas, 0 fallidas, 4 omitidas.** Son las cuatro integraciones opcionales existentes que requieren PostgreSQL aislado y TEST_REPLACEMENT_E2E (cámaras de sucursal, inventario, entrega de inventario y reemplazo). No se ejecutaron contra producción.
- **6 pruebas nativas Rust aprobadas**, sin fallos. Permanece la advertencia anterior por LOCK no utilizado. Compilación release/custom-protocol con dependencias bloqueadas, offline y configuración real de producción; sin devUrl, perfil Dev ni cambios de seguridad nativos.
- Dos validaciones completas en **Tauri real**: candidato y apertura desde el acceso habitual, ambas con producción, preferencias y autorización existentes. **65 sucursales, 63 DVR**. HTTPS validado por los mecanismos normales, sin excepciones TLS.
- Autorización administrativa disponible; lector Dev rechazado fuera de contexto. Renovación de sesión corta probada mediante un 401 simulado exclusivamente en un GET local: el mecanismo nativo recuperó la sesión sin regenerar ni copiar DPAPI. Selección, filtros y diagnósticos guardados se conservaron.
- Panel, Sucursales, Directorio técnico, Inventario, Diagnósticos, Administración y Alertas revisados. Navegación al DVR ${validation.alertResult.navigation.device}, sucursal ${validation.alertResult.navigation.branch}, canal ${validation.alertResult.navigation.channel}, sin pulsar Verificar ahora.
- Actualización automática de 30 segundos, foco, filtros y posición conservados. Desconexión simulada exclusivamente en el cliente: últimos datos retenidos y marcados desactualizados; recuperación posterior satisfactoria.
- Cuatro categorías contrastadas con incidencias actuales de la API. **${e.counts.confirmed} pérdidas de señal confirmadas, ${e.counts.pending} pendientes y ${e.total} incidencias de cámaras abiertas.** Las cifras son dinámicas. Los ${e.total} identificadores coinciden con la auditoría original; no se eliminaron ni resolvieron incidencias desde el cliente. La sucursal 07 conserva ${e.branch07Pending} pendientes.
- Los estados por canal se compararon con las respuestas reales almacenadas, incluidas read_only=true y network_requests=0. Se comprobaron filtros de confirmadas/pendientes/sucursal, contador de mostradas frente al total y ausencia de pendientes en el grupo confirmado. Revisión a **1366, 960 y 480** sin desbordamiento de página.
- Historial separado: ${validation.alertResult.resolvedRows} registros resueltos consultados sin modificaciones. No se invocaron rutas de ejecución de diagnósticos ni búsquedas de grabaciones; las lecturas adicionales son GET de información ya almacenada, limitadas a dos en paralelo y reutilizadas mientras no cambie su comprobación.

Evidencia: [cliente](client-full.log), [Rust](rust-tests.log), [compilación](BUILD.json), [candidato](CANDIDATE-VALIDATION.json), [acceso directo](SHORTCUT-VALIDATION.json), [estado final](FINAL-STATE.json).

## Cambios y trazabilidad

La presentación aprobada deja de estar limitada a Dev: se comparte en producción y desarrollo sin cambiar la política de permisos de cada perfil. Título **Incidencias abiertas**, contadores filtrados y clasificación de evidencia reciente. Solo cinco archivos de compilación difieren de r4: frontend/index.html, frontend/css/visual-stage1.css, frontend/js/incidents-app.js y los dos módulos nuevos signal-evidence.js y signal-workspace.js. Las fuentes nativas y controles de producción permanecen iguales; [revisión](SOURCE-REVIEW.json) y [manifiesto compilado](SOURCE-MANIFEST.json).

Al habilitar la vista en producción, cuatro pruebas anteriores utilizaban contratos simulados que solo devolvían incidencias y otra esperaba la presentación previa de r4. Se actualizaron los contratos de los GET guardados y la expectativa de r5, conservando las aserciones de navegación, permisos e historial. La suite completa posterior está aprobada. No se omitieron fallos.

El primer ensayo del candidato detectó una pérdida de foco durante la espera de actualización: no se publicó, se cerró el candidato y se reabrió r4. Su causa no quedó demostrada. Se conservó la evidencia first-CANDIDATE-FAILURE.json y se repitió **el mismo ejecutable**, añadiendo solo trazabilidad al validador. El nuevo ensayo y el posterior desde el acceso directo aprobaron el foco sin cambiar fuentes ni omitir la aserción. Registros: candidate-focus.json y shortcut-focus.json.

## Respaldo y reversión

Respaldo verificado: \`${backup}\\previous-production.exe\` y \`previous-production.lnk\`. El ejecutable r4 original permanece intacto en su ubicación anterior. No se copiaron perfiles, secretos ni DPAPI.

Para revertir: cerrar normalmente r5; ejecutar \`powershell.exe -NoProfile -File C:\\Proyectos\\la-plata-it-monitor\\design\\alerts-production-20261127\\rollback.ps1\`; abrir el acceso habitual. El script verifica los hashes y restablece el acceso hacia r4 conservado. Los validadores de publicación y apertura ejecutan reversión ante un fallo crítico. No hay migraciones ni cambios de dependencias.

## Capturas

[Alertas 1366](captures/shortcut-r5-1366.png) · [960](captures/shortcut-r5-960.png) · [480](captures/shortcut-r5-480.png) · [Sucursal 07 pendiente](captures/shortcut-branch07-pending.png).

**Ubuntu, PostgreSQL, DVR, intervalos, incidencias, reglas e históricos no fueron modificados.** No se usó SSH, no se ejecutaron diagnósticos manuales y no se realizó push. Se actualizó exclusivamente el cliente Windows y su acceso habitual; sin accesos duplicados.
`;
fs.writeFileSync(__dirname+'/INFORME.md',report);
fs.writeFileSync(__dirname+'/FINAL-HASHES.json',JSON.stringify({at:new Date().toISOString(),r4:hash(before.Executable),r5:hash(build.executable),backup:hash(backup+'/previous-production.exe'),shortcut:hash(before.Shortcut),originalIncidentIdsPreserved:true},null,2));
console.log('Final report and preserved-incident checks completed.');
