# Señal y grabación independientes por cámara

Validación y actualización: 12/11/2026, horario de Paraguay. Proyecto local: `C:\Proyectos\la-plata-it-monitor`.

## Resultado

Implementado y desplegado `6.5.42-camera-observations` en Ubuntu. Release `20261112T195116Z-c0e2ca8c`, revisión 17. El acceso directo de Windows apunta al cliente nuevo, comprobado mediante una ventana Tauri real y HTTPS a `https://10.0.111.140:9443`. No se modificaron DVR, credenciales, autorizaciones de red ni intervalos. No hubo migraciones ni push.

En **Sucursales → Cámaras: señal y grabación**, seleccionar una sucursal. Se muestran todos sus DVR con sus canales, señal y grabación independientes, política, intervalo consultado, fecha y antigüedad de cada comprobación y último segmento encontrado. Los enlaces llevan al detalle del DVR y a las incidencias de su sucursal/dispositivo. La actualización de 30 segundos solo consulta información guardada; no ejecuta diagnósticos.

Cerrar y volver a abrir la aplicación desde el acceso directo para cargar el cliente nuevo. Las ventanas anteriores abiertas no se cerraron por la fuerza.

## Evidencia y clasificación

La investigación consultó inventario, políticas y comprobaciones guardadas en PostgreSQL, sin nuevas solicitudes a DVR. `MODEL-EVIDENCE.json` conserva el resumen disponible por modelo y firmware. No se dedujo compatibilidad de grabaciones donde no existen búsquedas guardadas. La evidencia incluye modelos F1/K1/M1, de 4, 8 y 16 canales.

Las observaciones disponibles usan `video_inputs` para señal. Las resoluciones reconocidas y `NO VIDEO` conservan su interpretación existente; los formatos desconocidos continúan como no verificables. La detección por transmisiones sirve para inventario, no para afirmar señal o grabación. El campo de grabación del endpoint de estado tampoco sustituye la evidencia de segmentos.

| Componente | Presentación | Evidencia necesaria |
| --- | --- | --- |
| Señal | Con señal / Sin señal | Respuesta autenticada, canal informado y estado reconocido |
| Grabación | Grabación confirmada | Segmento válido encontrado en el intervalo, con perfil horario validado |
| Grabación | Sin segmentos (modo movimiento) | Política por movimiento confirmada y búsqueda completa sin coincidencias |
| Grabación | Falla confirmada | Política continua validada, ausencia demostrada, dos fallas automáticas y una incidencia activa correspondiente al canal y a la comprobación |
| Ambos | No verificable | Error, información insuficiente, búsqueda incompleta sin evidencia positiva, destino cambiado, equipo retirado o dato vencido |

Las observaciones caducan a dos intervalos más 30 segundos, con mínimo de dos minutos. Se muestran fechas en Paraguay. La señal y las grabaciones conservan sus propias fechas y orígenes; no se mezclan como un estado en vivo. Un segmento antiguo puede confirmar existencia dentro del período, pero no continuidad ni grabación actual. Bajo política continua, un segmento antiguo no oculta una interrupción confirmada. Las búsquedas parciales con segmentos válidos conservan evidencia positiva, sin afirmar cobertura completa.

El usuario confirmó que **08 y 65 graban por movimiento en todos los canales**. Se cambió exclusivamente `mode: unknown → motion` mediante la API administrativa existente desde Tauri, con autorización nativa, HTTPS y auditoría del servidor. Se conservaron habilitación, período de 24 horas, intervalo de 3600 segundos, umbral de ausencia y perfiles horarios `dvr_local` previamente validados. No existen excepciones por canal en esos dos equipos. No se modificó la programación de ningún DVR ni se habilitaron otros equipos. Evidencia: `MOTION-POLICY.json`.

## Validación desde Windows con datos reales guardados

Comprobación: 12/11/2026, 16:52 Paraguay. Son observaciones fechadas de PostgreSQL, no consultas en vivo iniciadas por la prueba.

| Sucursal | Canales | Señal observada | Grabaciones |
| --- | ---: | --- | --- |
| 08 | 8 | 3 con señal; 2 sin señal; 3 no verificables | Segmentos encontrados en los 8 durante el período consultado |
| 65 | 4 | 4 con señal | Segmentos encontrados en los 4 durante el período consultado |

En 08, el canal 02 muestra **Sin señal** y un segmento anterior del 12/11 a las 09:30:05; el canal 04 muestra **Sin señal** y un segmento anterior del 11/11 a las 18:45:36. Esta coexistencia es correcta: existencia histórica y señal son hechos independientes. Los canales 06–08 conservan señal no verificable, sin inventar un resultado a partir de sus grabaciones.

Tauri restauró la autorización nativa sin login interactivo. La prueba comparó cada etiqueta con la respuesta de la API, validó HTTPS y política de producción, ancho de 390 píxeles, cero errores JavaScript, cero escrituras inesperadas y cero solicitudes directas a DVR. Evidencias: `WINDOWS-VALIDATION.json`, `windows-branch-8.png`, `windows-branch-65.png`, `windows-cameras-mobile.png`.

## Incidencias y conservación

Se reutiliza el motor existente, sin modificarlo: confirmación de dos fallas, dos recuperaciones satisfactorias, historial y unicidad por dispositivo, problema y canal. La ausencia por movimiento o programación desconocida no abre una falla de grabación. Una lectura no verificable no resuelve una incidencia. Las pérdidas de señal y las interrupciones de grabación se mantienen como problemas independientes; no se supone una causa común sin evidencia.

Alertas conserva sus tarjetas separadas de cámaras sin señal y HDD/grabaciones. Las incidencias resueltas quedan en el historial. La vista nueva es una proyección de lectura: no crea ni cierra incidencias, no duplica comprobaciones ni cambia fechas históricas. Las pruebas SQL verifican que consultar repetidamente no modifica las cantidades de comprobaciones, canales o incidencias.

## Pruebas

| Prueba | Resultado |
| --- | --- |
| Suite backend completa (`npm test`) | 389 aprobadas, 0 fallidas; 33 pruebas condicionadas a entornos especiales omitidas |
| Suite desktop (`npm run desktop:test`) | 174 aprobadas, 0 fallidas; 2 integrales omitidas en la ejecución general y ejecutadas con su entorno aislado |
| PostgreSQL temporal Windows: proyección, programador, alertas, recuperación y cancelación | 12 aprobadas, 0 fallidas, 0 omitidas |
| Edge + PostgreSQL temporal y pruebas de interfaz seleccionadas | 5 aprobadas, 0 fallidas, 0 omitidas |
| Regresión integral existente en Edge: inventario, reemplazo, permisos, monitoreo y persistencia | 19 aprobadas, 0 fallidas, 0 omitidas |
| Ubuntu, Node.js 24 y PostgreSQL 16 aislado | 55 aprobadas, 0 fallidas, 0 omitidas |
| Compilación Tauri y NSIS | Correcta |
| Tauri real → HTTPS Ubuntu → PostgreSQL | Correcta para 08 y 65 |

El ensayo nativo reutilizó el mecanismo aislado previo: unidades transitorias con `PrivateNetwork`, PostgreSQL temporal, cuenta postgres, sin acceso a configuraciones del monitor ni al PostgreSQL operativo, CPU 25%, memoria 384 MiB por unidad, límites de procesos, I/O y duración. La instancia temporal fue detenida y eliminada. No se instalaron servicios de laboratorio permanentes. `NATIVE.json` vincula los hashes exactos probados con el parche desplegado; `NATIVE.tap` contiene los resultados.

La prueba Edge se ajustó para esperar la carga inicial del inventario antes de introducir autorización de prueba; una ejecución anterior detectó esa carrera del arnés. La repetición pasó sin omitir la autorización. Los cambios de servidor o autorización también cancelan consultas pendientes para impedir reutilizar un token nuevo con una lista anterior.

## Despliegue, seguridad y reversión

Se reutilizaron las primitivas protegidas del actualizador existente y su manifiesto aprobado. Antes de pausar el monitor: recibo nativo válido, hash del archivo instalado, esquema 019 y tooling esperado, controles de integridad, estado de unidades, políticas, respaldo cifrado fresco con SHA-256 y comparación de configuración. Después: publicación de release independiente, autorización persistente, arranque, guardián, temporizadores y HTTPS. El parche contiene únicamente `backend/src/diagnostics/overview.js`; no ejecuta DDL. Las herramientas instaladas no se reemplazaron.

El respaldo previo fue generado y comprobado por checksum. No se declara una restauración nueva del respaldo operativo en esta etapa: se conserva el mecanismo de recuperación y su validación previa. La restauración y el rollback ya existentes no se sustituyeron por un mecanismo distinto.

Estado final (`FINAL.json`, `APPLIED.json`): backend activo y habilitado, programador activo conservando sus equipos; guardián y backup activos; PostgreSQL y Nginx activos. Límite del monitor: CPU 25%, memoria 512 MiB, 128 tareas. Las protecciones y los intervalos ajenos a esta presentación permanecen iguales. Los backups, releases, datos e históricos anteriores se conservaron.

Rollback exclusivo de esta actualización, en Ubuntu y con privilegios administrativos autorizados:

```bash
sudo node -e "require('/var/lib/la-plata-it-monitor-pilot/camera-recording-validation/promote.cjs').rollback('ROLLBACK_CAMERA_SIGNAL_RECORDING').then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.message);process.exitCode=1})"
```

El rollback valida el release/base/configuración actuales, restaura el código anterior y mantiene esquema 019, inventario e historial. No revierte la política por movimiento confirmada: esa es una corrección administrativa válida anterior a la promoción. Si el estado cambió después, el procedimiento se detiene para revisar, sin forzar la reversión.

Windows: se conserva `artifacts/LaPlataITMonitor-alert-cards.exe` y el acceso directo previo en `La Plata IT Monitor.previous.lnk`. Para revertir el cliente, cerrar su ventana y restaurar esa copia del acceso directo. El ejecutable nuevo es `artifacts/LaPlataITMonitor-camera-recording.exe`, SHA-256 `407d22cceabfdc21e8b43c3dc2c70d54c4d4a8c6211de18a268603044232b416`.

## Archivos principales

- Backend: `backend/src/diagnostics/overview.js` (proyección aditiva con transacción de lectura).
- Cliente: `frontend/js/branch-cameras.js` (nuevo), `frontend/js/inventory-app.js`, `frontend/index.html`, `frontend/css/dashboard.css`.
- Pruebas: `backend/test/camera-observations.test.js`, `backend/test/dvr-overview.integration.test.js`, `backend/test/camera-provenance.test.js`, `backend/test/camera-promotion.test.js`, `backend/test/alert-cards-provenance.test.js`, `desktop/test/branch-cameras.test.js`, `desktop/test/branch-cameras-e2e.test.js`.
- Procedencia: `backend/scripts/verify-camera-revision.cjs`, `backend/scripts/verify-client-provenance.cjs`, `SOURCE-CHANGES.json`, snapshots originales y hashes exactos. No se alteraron las aprobaciones anteriores ni se aceptan cambios arbitrarios de fuente.
- Preparación, prueba y operación: scripts, manifiesto, parche, recibos y capturas de este directorio. No contienen secretos de DVR ni tokens administrativos.

## Límites y próximos pasos

La política de los demás DVR debe confirmarse individualmente antes de interpretar ausencia como movimiento o como falla continua. No se ampliaron búsquedas automáticas a otros equipos. Una función sin evidencia guardada se considera no comprobada, no incompatible por suposición. Los resultados desconocidos de señal requieren investigar el formato real del modelo antes de reconocer valores nuevos.

En movimiento, no hay fundamento para afirmar que una cámara dejó de grabar solo porque pasó tiempo sin segmentos. Esa ausencia queda informativa; una falla requiere evidencia adicional confirmada. La vista no demuestra continuidad de video ni descarga grabaciones.
