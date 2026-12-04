# Presentación de alertas horarias — Etapa 6.5.39

Implementado y validado el **10/11/2026**, horario de Paraguay.

## Resultado de la revisión

**No se detectó un error aritmético en el backend.** Se volvieron a interpretar las horas originales de los ocho DVR habilitados usando el parser de Ubuntu, y se contrastaron con el instante UTC almacenado, la referencia real de cada medición y la clasificación aplicada. Las diferencias coincidieron con las respuestas API.

La presentación anterior ocultaba la hora de referencia de cada comparación, mostraba segundos poco legibles y mezclaba las horas normalizadas con la hora original del equipo. Esto dificultaba verificar visualmente el resultado.

Lecturas reales observadas en Windows a las **10:37**, correspondientes a verificaciones automáticas alrededor de las **10:32**:

| Sucursal | Hora original declarada por el DVR | Hora DVR en Paraguay | Referencia en Paraguay | Desfase mostrado |
|---|---|---|---|---|
| 04 | 2026-11-10T10:31:59+08:00 | 09/11/2026 23:31:59 | 10/11/2026 10:32:00 | ≈ 11 h 00 min · atrasado |
| 05 | 2026-11-10T10:32:00-04:30 | 10/11/2026 12:02:00 | 10/11/2026 10:32:01 | ≈ 1 h 30 min · adelantado |
| 26 | 2026-11-10T10:31:53+08:00 | 09/11/2026 23:31:53 | 10/11/2026 10:31:54 | ≈ 11 h 00 min · atrasado |

Los DVR 04 y 26 declaran `+08:00` / `CST-8:00:00`. Por eso su hora original 10:31 equivale a 23:31 del día anterior al convertir el instante a Paraguay. El DVR 05 declara `−04:30`; su hora original 10:32 equivale a 12:02 en Paraguay, unos 90 minutos después de la referencia. Se toman los desplazamientos que realmente reportan los dispositivos: no se sustituyen por una zona supuesta ni se modifican sus configuraciones.

La última fecha/hora de comprobación y la referencia NTP siguen visibles. Son observaciones almacenadas, no lecturas en vivo. La hora original y la zona se consultan en **Hora original y zona**.

## Cambios de presentación

- Desfases como **11 h 00 min · atrasado** y **1 h 30 min · adelantado**. Diferencias inferiores a un minuto: **Menos de 1 min**, con su dirección.
- El símbolo **≈** indica redondeo al minuto. El umbral se sigue evaluando con la precisión original: exactamente una hora está permitida con fecha coincidente; una fracción superior sigue siendo crítica aunque la presentación redondeada sea próxima a una hora.
- La tabla muestra, para cada equipo, **hora DVR** y **referencia** en Paraguay. La referencia es el punto medio de la consulta utilizado en el cálculo, no la fecha de actualización de la pantalla ni la última consulta NTP.
- Las descripciones conocidas de incidencias horarias se presentan en Paraguay con horas/minutos, tanto en listado como en detalle. La transformación ocurre solo en el frontend; el texto histórico de PostgreSQL queda intacto. Un formato desconocido se conserva y no se reinterpreta por suposición.
- El aviso horario en Grabaciones reutiliza el mismo formato legible.

## Reglas preservadas

No se modificó la política `paraguay-date-3600-v2`: fecha distinta en Paraguay o diferencia absoluta mayor a una hora generan crítica tras dos lecturas; misma fecha y hasta una hora inclusive no generan nueva alerta. Se mantienen frecuencia de 15 minutos, doble confirmación, recuperación automática, No verificable ante fallos y controles administrativos.

Los perfiles de fechas de las búsquedas de grabaciones permanecen independientes del reloj ISAPI. No se cambiaron parsers, intervalos, credenciales, dispositivos habilitados, incidencias almacenadas ni tablas. **No se modificó ningún DVR.**

## Archivos modificados

- `frontend/js/clock-presentation.js`: duración legible, comparación con referencia y formato de descripciones históricas conocidas.
- `frontend/js/incidents-app.js`: utiliza la presentación horaria en listado y detalle.
- `frontend/index.html`: encabezado comparativo y explicación del redondeo.
- `desktop/test/clock.test.js`: pruebas de duración, referencias, zonas y conservación de textos.
- `backend/scripts/verify-client-provenance.cjs`: registro de esta actualización autorizada.

Esta carpeta contiene pruebas de API/Tauri, copia anterior de los archivos, manifiesto de cambios, hashes, registros y capturas. **No requiere migraciones ni paquete backend nuevo.**

## Validaciones

| Validación | Resultado |
|---|---|
| Regresión completa backend, PostgreSQL temporal y DVR simulados | **536 aprobadas**, 0 fallidas/omitidas |
| Regresión final frontend, incluyendo integración de navegador y PostgreSQL independiente | **173 aprobadas**, 0 fallidas/omitidas |
| Grupo dirigido de cálculo y presentación horaria | **17 aprobadas** |
| Grupo dirigido de reloj e incidencias tras el ajuste final | **11 aprobadas** |
| API HTTPS Ubuntu y reconstrucción del cálculo desde las horas originales | **6 comprobaciones aprobadas** más la comparación de los 8 DVR habilitados |
| Ejecutable Tauri real contra Ubuntu | **10 comprobaciones aprobadas** |

Los grupos dirigidos se superponen; no se suman como pruebas únicas. La prueba nativa verificó las tres sucursales, las horas normalizadas, su referencia exacta, el formato mostrado, el despliegue de datos originales, las descripciones de incidencias, el acceso al panel y el historial de grabaciones. Cero errores JavaScript, cero tráfico directo Windows→DVR y cero diagnósticos iniciados desde el cliente.

Evidencias: `evidence/ubuntu-live.json`, `live-comparison.json`, `native-results.json`, `paraguay-clock-verified.png`, `clock-incidents-readable.png`, `regression.log`, `desktop-final.log` y `clock-incidents.log`.

## Estado final y reversión

Ubuntu conserva el release **20261110T122337Z-5c2c5f1d**. Se verificaron salud HTTPS, programador activo, integridad del despliegue y guardián activo por SSH. **No fue necesario actualizar ni reiniciar el backend.** No se alteraron PostgreSQL, Nginx, nftables ni servicios existentes. No se hicieron consultas ISAPI nuevas desde las pruebas; el monitoreo previamente autorizado continuó su programación.

Cliente Windows actualizado, acceso directo apuntando al nuevo ejecutable y ventana abierta:

`artifacts/LaPlataITMonitor-6539.exe`

SHA-256: **2f3ae284d2d30246153c242a07f1bcaeb43775a3077e347a6cd9df9ec3ed20d3**.

Tauri con recursos incorporados, política de producción y compilación debug, sin excepciones TLS. Se conservan el ejecutable anterior y `shortcut-before.lnk`. Para revertir la presentación basta abrir el ejecutable 6538 o restaurar ese acceso directo; no requiere acciones en Ubuntu ni cambios de datos.

No se realizó push. No quedan bloqueos para esta mejora. Cualquier cambio de zona/fecha/hora de los DVR queda fuera de esta intervención: la aplicación solo detecta y notifica.
