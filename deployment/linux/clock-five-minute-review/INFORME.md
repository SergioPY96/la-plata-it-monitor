# Reloj y zona horaria cada cinco minutos

11/11/2026. **Aplicado en Ubuntu después de pruebas locales y nativas aisladas.** Despliegue `6.5.42-clock5`, ID `20261111T203931Z-915efb72`. Salud y protecciones verificadas a las **17:40:28 de Paraguay**. Sin migraciones: esquema 019 conservado.

## Alcance aplicado

| Comprobación | Antes | Después |
|---|---|---|
| Fecha/reloj y zona horaria del DVR | 15 minutos | **5 minutos** |
| Diagnóstico general DVR: conectividad ISAPI, señal y HDD | Configuración previa, actualmente 15 minutos | Sin cambios |
| Otro equipo TCP | 15 minutos | Sin cambios |
| Grabaciones habilitadas, sucursales 08 y 65 | 60 minutos, consultando 24 horas | Sin cambios |
| Actualización visual | 30 segundos | Sin cambios |

No se habilitaron nuevas sucursales o equipos, modificaron credenciales, consultaron masivamente otros destinos ni cambiaron configuraciones de DVR. El cambio solo aumenta la frecuencia de la consulta de lectura `/ISAPI/System/time` de los DVR ya autorizados y habilitados.

## Evaluación de capacidad

Con las observaciones existentes de 24 horas, una comprobación de reloj tarda 0,103 segundos de media y 0,188 segundos P95. Para 65 DVR, pasar de cuatro a doce lecturas por hora representa:

- **520 comprobaciones adicionales por hora**, no 520 por DVR.
- Aproximadamente 1.040 solicitudes HTTP adicionales/hora si cada consulta necesita el desafío Digest y la lectura autenticada: 0,29 solicitudes/s agregadas, sin reintentos extra.
- Aproximadamente 54 segundos adicionales de ocupación de trabajador por hora usando la media; 98 segundos usando P95. Es una proyección de tiempos de ocupación, no una medición de CPU por solicitud.

Con 65 DVR, diagnóstico general a 15 minutos, reloj a cinco, grabaciones a 60 minutos y además 65 equipos TCP a 15 minutos, la demanda prevista es **1.365 trabajos/hora**, frente al límite existente de 3.600 despachos/hora. No requiere aumentar el despacho ni la concurrencia.

Incluso si los 65 DVR tuviesen grabaciones cada 15 minutos, la demanda nominal de ese inventario sería 1.560 trabajos/hora; no se aplicó ese cambio. Estos cálculos no prometen las mismas latencias con destinos lentos, fallos persistentes, búsquedas largas o un inventario sin límite de dispositivos. Se conservan la cola y los límites ante degradación; una consulta fallida sigue sin demostrar recuperación.

Los recursos observados en Ubuntu eran aproximadamente 51 MiB de memoria del backend, 11 tareas y baja carga del host. Se conservaron los límites: concurrencia global dos, bloqueo por dispositivo/entre instancias, despacho de un segundo, pool de conexiones existente, CPU del backend 25% de una CPU, memoria 512 MiB y límites de I/O heredados. No se modificaron systemd, nftables, PostgreSQL, Nginx ni las políticas instaladas para permitir la actualización.

## Cambio técnico mínimo

- `backend/src/diagnostics/clock.js`: intervalo único de 300 segundos y ventana máxima entre lecturas/frescura de 450 segundos, equivalente a 1,5 períodos. Los umbrales de fecha, desfase y zona horaria siguen iguales.
- `backend/src/diagnostics/clock-store.js`: usa la misma ventana al validar una eventual reevaluación de lecturas almacenadas.
- `backend/src/diagnostics/service.js`: registra el intervalo real de 300 segundos en las nuevas comprobaciones de reloj.
- `backend/src/monitoring/service.js`: programa el siguiente trabajo de reloj a 300 segundos; las agendas generales y de grabaciones quedan intactas. Los nuevos registros de reloj tienen primera fecha prevista a cinco minutos, no dependen del default histórico de la tabla.
- `frontend/index.html`: texto explicativo actualizado a cinco minutos. No cambió la actualización visual.

Se mantienen dos lecturas satisfactorias consecutivas, independientes y del mismo destino para recuperación. Un error, cambio de configuración o separación superior a 7,5 minutos interrumpe la racha; no se cierra una incidencia con evidencia vieja ni con una sola lectura correcta. Los checks históricos no se reescribieron y conservan su intervalo original.

El plazo normal de recuperación es aproximadamente **5–10 minutos desde la corrección**, más despacho, consulta y refresco visual. Al desplegar se conservaron las fechas pendientes anteriores para evitar un barrido inmediato: cada agenda adopta cinco minutos en su siguiente ejecución. Por ello puede existir una transición inicial de hasta un turno previo de 15 minutos, y observaciones antiguas pueden verse temporalmente «No verificable». Esto no abre por sí solo una falla física ni cierra una incidencia.

## Pruebas antes de aplicar

| Validación | Resultado |
|---|---|
| Suite general backend | **351 aprobadas, 0 fallidas, 31 omitidas** |
| Suite general escritorio | **156 aprobadas, 0 fallidas, 1 omitida** |
| PostgreSQL temporal local, reloj/recuperación y carga de 65 DVR | **32 aprobadas**, sin fallos u omisiones |
| Interfaz de reloj y alertas en el ensayo local | **15 aprobadas**, sin fallos |
| Ensayo nativo Ubuntu, Node.js 24 y PostgreSQL 16 | **32 aprobadas**, sin fallos u omisiones |
| Promoción: alcance, evidencia, reversión y finalización del respaldo | **3 aprobadas**, sin fallos |

Las omisiones de las suites generales corresponden a pruebas que requieren activar su entorno; las integraciones relevantes se ejecutaron explícitamente por separado.

El ensayo de 65 DVR usa tres instancias, cuatro rondas (260 lecturas simuladas), concurrencia global máxima dos, apertura después de dos lecturas incorrectas y recuperación solo después de dos correctas. Verifica que las agendas de diagnóstico general, grabaciones y un equipo TCP sean exactamente iguales antes y después, que el TCP no reciba trabajos de reloj y que no existan checks duplicados. Se acelera el despacho en el arnés para ejecutar las rondas sin esperar horas; la tasa del despacho real se evaluó separadamente mediante el presupuesto de trabajos.

El ensayo nativo copió el release instalado y superpuso exclusivamente los cuatro archivos de backend, comprobando sus hashes de origen. Se ejecutó con PostgreSQL 16 temporal, red privada, secretos reales inaccesibles, CPU 25%, memoria 384 MiB por unidad e I/O limitado. No podía acceder a los DVR o al PostgreSQL operativo. Se detuvo el clúster temporal y se limpió su directorio. No se presenta como una prueba de saturación del servidor completo con 65 DVR reales.

Durante la preparación se corrigieron datos del arnés (referencia NTP y credenciales ficticias) y una comprobación demasiado temprana del respaldo: ahora se espera su finalización real y se rechaza fallo o timeout. El primer intento de promoción se detuvo antes de parar el backend por esa comprobación temprana; el respaldo real había terminado correctamente. No se omitió el control.

## Promoción y verificación real

Se reutilizaron las primitivas ya verificadas del actualizador 6.5.42: verificación completa de integridad, snapshot de release, publicación atómica, protección de configuración y arranque mediante las unidades existentes. No se reemplazaron sus herramientas. El adaptador `promote.cjs` permite solo los cuatro archivos de reloj ensayados y exige una evidencia nativa reciente cuyos hashes coincidan exactamente con el contenido a instalar.

Antes de parar el backend se creó y verificó un respaldo cifrado nuevo. No se ejecutó DDL ni se tocó `schema_migrations`. La promoción realizó un reinicio controlado del monitor; el guardián completo aceptó el release nuevo, se recuperaron los temporizadores y HTTPS verificó certificado y disponibilidad.

Estado validado:

- Backend activo y habilitado; salud `ready=true`, programador activo, `NRestarts=0` por fallos.
- Esquema: 19 migraciones, hash `fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce`.
- Herramientas conservadas, hash `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0`.
- Configuración de monitoreo comparada antes/después por el mecanismo existente, sin cambios de habilitación ni intervalos de otros tipos.
- A las **17:42:35**, PostgreSQL ya mostraba nuevas lecturas de reloj de sucursales 06, 07 y 17 con `interval_seconds=300` y **300 segundos exactos entre `last_attempt_at` y `next_due_at`**. Los diagnósticos generales/TCP seguían a 900 segundos y las grabaciones a 3.600.
- A las **17:46:21**, se confirmó la segunda ejecución real: intervalos entre lecturas finalizadas de **300,261 s (06), 300,220 s (07) y 301,245 s (17)**. Backend, guardián y temporizador de respaldos seguían activos. Evidencia: `OBSERVED-CADENCE.json`.

No se aplicó la corrección HDD pendiente: el release nuevo parte de los archivos realmente instalados y solo reemplaza los cuatro del reloj. No se copió todo el árbol local de desarrollo.

## Windows

Cliente release compilado y probado contra el backend por HTTPS con validación TLS normal. Las filas recibidas por Tauri informan 300 segundos y el texto indica cinco minutos. La sonda no solicitó diagnósticos ni escribió dispositivos y registró cero errores JavaScript.

Ejecutable: `artifacts/LaPlataITMonitor-clock5.exe`. SHA-256: `75ec37fd50f261f1db5618979cf879c692809986ae0fb1c810a84903721fc8a1`.

El acceso directo del escritorio apunta al cliente nuevo. Se conservó el ejecutable anterior y una copia del acceso directo. La ventana de usuario que ya estaba abierta no se cerró a la fuerza; al reabrir desde el acceso actualizado cargará también el texto nuevo. El backend funciona a cinco minutos independientemente del cliente abierto.

## Reversión

La promoción tiene recuperación automática al release anterior si falla el arranque o la verificación; si también falla esa recuperación, detiene únicamente el monitor. No elimina historia ni revierte tablas.

Para una reversión manual posterior, con acceso administrativo autorizado y sin modificar herramientas originales:

```sh
sudo /usr/bin/node -e "require('/var/lib/la-plata-it-monitor-pilot/clock-five-minute-validation/promote-v2.cjs').rollback('ROLLBACK_CLOCK_ONLY_300_SECONDS').then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('Reversión no completada; revisar el monitor');process.exitCode=1})"
```

El procedimiento verifica baseline, release anterior, hashes y protecciones, recupera el código previo y vuelve a validar HTTPS y configuración. Conserva esquema 019 e historial. No ejecutar el rollback anterior de la migración 018→019 para revertir este cambio de reloj.

Para el cliente, restaurar `shortcut-before.lnk`; no es necesario modificar PostgreSQL. No se ejecutó una reversión real en producción después del éxito ni se afirma haber ensayado de nuevo toda la recuperación nativa del guardián para este adaptador: se reutiliza el mecanismo previo probado, con pruebas del nuevo alcance/evidencia y del flujo de recuperación existente.

## Evidencias y archivos

`NATIVE.json`, `APPLIED.json`, `DATABASE-AFTER.json`, `MANIFEST.json`, `SOURCE-CHANGES.json`, `windows-clock5.json`, `windows-clock5.png`, registros `*-tests.log` y `windows-build.log`.

Herramientas locales de esta etapa: `native-tests.py`, `promote.cjs`, `PATCH.json`, `windows-live.cjs`. Pruebas añadidas: `clock-five-minute.integration.test.js`, `clock-five-minute-promotion.test.js`. La revisión de procedencia queda acotada mediante `verify-clock-cadence-revision.cjs`, con hashes exactos, manteniendo los rechazos de cambios no revisados. No se crearon migraciones ni se hizo push.

**Resultado:** reloj y zona a cinco minutos, doble confirmación y demás frecuencias conservadas. No fue necesario ampliar límites de CPU, memoria, concurrencia o despacho.
