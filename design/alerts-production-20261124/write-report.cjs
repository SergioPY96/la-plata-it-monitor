const fs=require('fs'),path=require('path'),read=f=>JSON.parse(fs.readFileSync(__dirname+'/'+f,'utf8').replace(/^\uFEFF/,''));const before=read('BEFORE.json'),build=read('BUILD.json'),validation=read('SHORTCUT-VALIDATION.json'),final=read('FINAL-STATE.json');if(validation.sha256!==build.sha256||!validation.cleanupComplete||!validation.alertsRedesignValidated||final.SHA256!==build.sha256||!final.NormalLaunch||!final.DPAPIUnchanged)throw Error('Final delivery evidence incomplete');const a=validation.alertResult;
const text=`# Alertas en producción Windows — 24/11/2026

## Estado final

Se actualizó exclusivamente el cliente Windows de **${before.Build}** a **${build.build}**, mediante el acceso directo habitual. El cliente quedó abierto desde ese acceso, con perfil productivo, HTTPS y autorización administrativa existentes. No se creó otro acceso directo en el escritorio.

| Elemento | Resultado |
|---|---|
| Ejecutable instalado | \`${path.resolve(build.executable)}\` |
| SHA-256 anterior r3 | \`${before.ExecutableSHA256.toLowerCase()}\` |
| SHA-256 nuevo r4 | \`${build.sha256}\` |
| Acceso directo | \`${before.Shortcut}\` |
| Argumentos conservados | Vacíos |
| Identidad | \`com.laplata.itmonitor\` |
| Versión interna Tauri conservada | \`0.1.0\`; revisión de entrega: \`${build.build}\` |
| Servidor utilizado | \`https://10.0.111.140:9443\` |
| Apertura normal final, UTC | ${final.At} |
| Perfil y DPAPI | Conservados; hashes de archivos de autorización sin cambios |

Evidencias: [compilación](BUILD.json), [publicación del acceso](SHORTCUT-UPDATED.json), [apertura final](FINAL-STATE.json).

## Revisión de fuentes y pruebas

Se compararon todas las entradas de compilación contra el manifiesto del r3 y los hashes aprobados en \`design/alerts-visual-20261124/SHA256.json\`. Coinciden con el r3 más la mejora de Alertas; no se encontraron cambios de fuentes de compilación ajenos a ese alcance. La carpeta no contiene metadatos \`.git\`, por lo que la comparación se documenta mediante manifiestos, no mediante un estado de Git.

No se modificaron fuentes funcionales durante esta entrega. Los cambios preparados para publicación son la tabla y filtros de Alertas, el modo compacto de las tarjetas, la navegación al diagnóstico y el regreso con contexto, los estilos y las pruebas ya aprobadas. No requieren actualización del backend ni migraciones.

| Validación | Resultado |
|---|---|
| Suite completa del cliente | **242 aprobadas, 0 fallidas, 4 omitidas**; 246 casos |
| Suite nativa Rust | **6 aprobadas, 0 fallidas** |
| Compilación release/custom-protocol | Aprobada; dependencias bloqueadas y modo offline |
| Candidato r4 con perfil real de producción | Aprobado |
| r4 abierto desde el acceso directo actualizado | Aprobado |
| Apertura normal final sin depuración | Aprobada; aplicación abierta |

Las cuatro integraciones opcionales requieren PostgreSQL aislado y \`TEST_REPLACEMENT_E2E\`: cámaras de sucursal, dos variantes de inventario/entrega y reemplazo integral. Se revisaron y no se cuentan como aprobadas. No se ejecutaron sobre la base productiva. Rust conserva una advertencia previa por un \`LOCK\` no utilizado.

Registros: [cliente](client-full.log), [Rust](rust-tests.log), [compilación](build.log), [fuentes revisadas](SOURCE-REVIEW.json), [manifiesto compilado](SOURCE-MANIFEST.json).

## Validación real desde el acceso directo

Se comprobaron **${validation.dvrs} DVR registrados y ${validation.branches} sucursales**, Panel general, Sucursales, Directorio técnico, Inventario DVR, Diagnósticos, Administración y Alertas. Se verificó que producción no presenta el indicador de desarrollo, mantiene disponibles sus controles administrativos y rechaza los comandos del lector Dev fuera de contexto.

La restauración administrativa utilizó el mecanismo nativo y los archivos productivos existentes. Se probó una renovación real de sesión corta tras una respuesta 401 simulada localmente a un GET; no se regeneró ni eliminó la autorización persistente. La prueba se repitió después de filtrar Alertas, conservando los filtros y resultados del mismo equipo.

Los contadores se contrastaron con las incidencias devueltas en ese momento por la API. No se exigieron las cifras de la revisión visual anterior:

| Categoría | Incidencias confirmadas activas | Sucursales afectadas |
|---|---:|---:|
${a.categories.map(c=>'| '+({time:'Fecha y horario',signal:'Cámaras sin señal',storage:'HDD y grabaciones',offline:'DVR fuera de línea'}[c.id])+' | '+c.count+' | '+c.branches+' |').join('\n')}

Total de categorías: **${a.confirmedActiveCount} incidencias activas**. Las sucursales no se suman entre categorías, porque una misma puede estar afectada por varios problemas. Los datos continúan cambiando con el monitoreo habitual.

Se validaron filtros por sucursal, categoría y estado, y «Ver detalle» sobre la incidencia **${a.navigation.incident}**, sucursal **${a.navigation.branch}**, dispositivo **${a.navigation.device}**, canal **${a.navigation.channel}**. El diagnóstico abrió el equipo correcto, identificó el canal y mantuvo habilitadas las acciones productivas autorizadas; no se pulsó «Verificar ahora». El regreso conservó los filtros.

Se observó una actualización automática después de 30 segundos, con foco y desplazamiento conservados. Ante una falla de conexión simulada exclusivamente en el cliente, permanecieron los datos y contadores previos con aviso de desactualización; una consulta satisfactoria recuperó la vista. No se inventaron ceros por el error.

El historial se mantuvo separado de las incidencias activas: se consultaron **${a.resolvedRows} registros resueltos** en una página del historial existente, con fechas de apertura/recuperación y sin cambiar sus estados.

Evidencias completas: [candidato](CANDIDATE-VALIDATION.json), [validación desde el acceso](SHORTCUT-VALIDATION.json). Las solicitudes observadas están enumeradas en esos archivos: solo consultas almacenadas de inventario, diagnóstico e incidencias; no se invocaron rutas de ejecución de diagnósticos ni búsquedas de grabaciones. Los POST técnicos de renovación administrativa permanecen en el mecanismo nativo existente; no hubo escrituras de negocio.

## Capturas

- [Alertas r4](captures/shortcut-alerts-r4.png).
- [Acceso al DVR y canal](captures/shortcut-alert-diagnostic.png).
- [Desconexión simulada](captures/shortcut-offline.png).
- [Historial separado](captures/shortcut-history.png).
- [Panel general](captures/shortcut-panel.png).
- [Sucursales](captures/shortcut-branches.png).
- [Directorio técnico](captures/shortcut-directory.png).
- [Inventario](captures/shortcut-inventory.png).
- [Diagnósticos](captures/shortcut-diagnostics.png).
- [Administración](captures/shortcut-administration.png).

## Respaldo y reversión

Respaldo verificable de la versión r3 y del acceso original:

- \`C:\\Proyectos\\la-plata-it-monitor\\design\\alerts-production-20261124\\rollback\\previous-production.exe\`.
- \`C:\\Proyectos\\la-plata-it-monitor\\design\\alerts-production-20261124\\rollback\\previous-production.lnk\`.

El r3 también permanece intacto en \`${before.Executable}\`. No se eliminaron versiones anteriores. Solo se copiaron el ejecutable y el acceso; no se copiaron autorizaciones DPAPI.

Para revertir: cerrar normalmente el r4 y ejecutar en PowerShell:

\`\`\`powershell
Set-Location C:\\Proyectos\\la-plata-it-monitor
& .\\design\\alerts-production-20261124\\rollback.ps1
Start-Process -FilePath '${before.Shortcut}'
\`\`\`

El script verifica los hashes y restaura el acceso original hacia el r3 conservado. No toca preferencias ni archivos DPAPI. El validador está preparado para cerrar exclusivamente el candidato, restaurar el acceso y abrir el r3 ante un fallo posterior a publicación.

## Incidencias del ensayo y alcance de seguridad

Un primer intento previo a publicar terminó por una operación PowerShell local; el acceso permaneció en r3. Otro ensayo comprobó el selector mientras el detalle todavía estaba cargando. Se corrigió la sincronización del validador para esperar el equipo y contexto reales; no se modificó el cliente para omitir controles ni compensar errores en el servidor. Se repitieron satisfactoriamente los ensayos completos, primero con el candidato y después desde el acceso actualizado. Los archivos de fallo anteriores se conservan para trazabilidad; el resultado vigente consta en \`SHORTCUT-VALIDATION.json\` y \`FINAL-STATE.json\`.

**Ubuntu, PostgreSQL, DVR, intervalos, reglas de incidencias e históricos no fueron modificados.** No se usó SSH ni se ejecutaron migraciones. No se ejecutaron diagnósticos manuales adicionales, ni se copiaron credenciales Dev a producción, ni se regeneraron o eliminaron autorizaciones DPAPI. No se realizó push.
`;
fs.writeFileSync(__dirname+'/INFORME.md',text);console.log('Final report generated from successful production evidence.');
