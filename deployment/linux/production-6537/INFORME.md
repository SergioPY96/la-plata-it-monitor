# Etapa 6.5.37 — Monitoreo automático de fecha y hora de DVR

Implementado el 09/11/2026 en Ubuntu `10.0.111.140` y en la aplicación Windows.

## Resultado

La aplicación consulta periódicamente **GET `/ISAPI/System/time`** de los DVR registrados y habilitados. La comprobación de hora tiene una programación persistente de **900 segundos**, independiente del intervalo del diagnóstico general o de las grabaciones.

No se incorporó ninguna operación para ajustar fechas, horarios, NTP ni configuraciones de los DVR. La nueva funcionalidad solo lee su hora. Se respetan la pausa global, las sucursales y los dispositivos deshabilitados, los destinos autorizados, los certificados y los permisos actuales.

En **Alertas → Fecha y hora de los DVR** se muestran sucursal, DVR e IP, hora normalizada a Paraguay, hora y zona originales reportadas por el equipo, diferencia firmada, estado y fecha de comprobación. Las incidencias confirmadas se integran al listado, los contadores y el historial existentes.

## Reglas

| Diferencia absoluta DVR − Ubuntu | Resultado |
|---|---|
| Hasta 30 segundos inclusive | Dentro del umbral |
| Más de 30 segundos | Advertencia al repetirse en dos verificaciones consecutivas |
| Más de 120 segundos | Alerta crítica al repetirse en dos verificaciones consecutivas |
| Dos lecturas normales consecutivas tras una incidencia | Recuperación registrada y cierre automático |
| Referencia NTP no válida, lectura fallida o datos no interpretables | **No verificable**, sin abrir una desincronización |

Un valor positivo significa que el instante informado por el DVR está adelantado; uno negativo, atrasado. Los umbrales se aplican después de interpretar los desplazamientos horarios, no comparando textos de hora local.

Una primera lectura anormal queda **pendiente de confirmación**. Dos lecturas que superen 30 segundos confirman advertencia; para subir a crítica hacen falta dos lecturas superiores a 120 segundos. La reducción de gravedad también se confirma. Una lectura no verificable o una separación excesiva entre lecturas interrumpe la secuencia. Una incidencia previamente confirmada conserva su historial y no se declara recuperada por falta de datos.

## Referencia del servidor y zonas horarias

Antes de comparar, Ubuntu debe informar `NTP=yes` y `NTPSynchronized=yes`. Se consultan propiedades de solo lectura mediante `timedatectl show`, con ejecución acotada y sin shell. La referencia se conserva como máximo 30 segundos y una referencia demasiado antigua se rechaza para la medición. Estas propiedades distinguen la habilitación del servicio NTP y la sincronización que informa el kernel, según la [documentación oficial de systemd](https://freedesktop.org/software/systemd/man/latest/org.freedesktop.timedate1.html).

La hora del DVR se compara con el punto medio de la consulta para reducir el efecto de la latencia. Una medición excesivamente lenta o afectada por un salto del reloj del servidor se clasifica como no verificable.

Se reutiliza el analizador horario probado para ISAPI: fechas con `Z`, desplazamientos explícitos, zonas POSIX de Hikvision e identificadores IANA. Las fechas inválidas, las zonas desconocidas y las horas locales ambiguas no se convierten en desfases.

El perfil local-Z de búsquedas de grabaciones del DVR 03 se mantiene independiente: **no se aplica a la lectura del reloj**. Su endpoint de hora informa el desplazamiento `−03:00` correctamente.

## Integración con alertas y grabaciones

- Tipo de incidencia `clock`, con gravedad de advertencia o crítica, sin duplicar incidencias activas del mismo DVR.
- Apertura, nuevas observaciones, cambio de gravedad y recuperación registrados con sus comprobaciones de origen.
- Identificación por sucursal, dispositivo e IP; la descripción conserva hora del DVR, referencia Ubuntu, diferencia y comprobación.
- Apertura y recuperación integradas a la bandeja de notificaciones existente.
- Estado reconocido y cierre administrativo compatibles con el seguimiento existente. Un cierre administrativo reinicia la confirmación: una falla posterior necesita dos lecturas nuevas.
- Advertencia en Grabaciones cuando existe un desfase confirmado. Se actualiza con los datos automáticos guardados, sin ejecutar otra consulta al DVR. Si la comprobación actual es no verificable, el aviso identifica que conserva una confirmación anterior.

La aplicación Windows actualiza las observaciones guardadas mediante la consulta periódica existente. El monitoreo continúa en Ubuntu aunque Windows esté cerrado.

## Validación real de la primera ronda

Ubuntu confirmó su sincronización NTP. Se registraron **9 DVR activos en inventario**, de los cuales **8 estaban habilitados** para monitoreo. Los ocho habilitados completaron una lectura automática. El DVR de sucursal 01 permanece deshabilitado y se muestra como **No verificable — monitoreo deshabilitado o pausado**.

Instantánea tomada alrededor de las **17:15 del 09/11/2026**, hora Paraguay:

| Sucursal | Diferencia aproximada | Estado en esa primera ronda |
|---|---|---|
| 02 | −0,884 s | Sincronizado |
| 03 | −1,897 s | Sincronizado |
| 04 | −39.600,895 s, unas 11 horas | Pendiente de segunda confirmación |
| 05 | +5.399,046 s, unos 90 minutos | Pendiente de segunda confirmación |
| 08 | −0,887 s | Sincronizado |
| 26 | −39.601,894 s, unas 11 horas | Pendiente de segunda confirmación |
| 61 | −1,888 s | Sincronizado |
| 65 | −0,918 s | Sincronizado |

Los DVR 04 y 26 reportan hora con desplazamiento **`+08:00`** y zona `CST-8:00:00`. El DVR 05 reporta **`−04:30`** y zona `CST+4:30:00`. Aunque sus cifras de hora local se parecen a las de Paraguay, los instantes que declaran sus desplazamientos difieren de Ubuntu. Windows muestra también esos valores originales para que Soporte pueda interpretar el motivo.

**No se adelantó la segunda comprobación ni se alteró ningún reloj para provocar alertas.** En la instantánea de validación todavía había cero incidencias horarias confirmadas. La siguiente ronda natural estaba prevista para las 17:30. Se esperó esa ronda, sin adelantarla: su resultado figura a continuación. Las reglas de escalamiento y recuperación también se verificaron de manera automatizada en entornos independientes.

Evidencias de la primera ronda: `evidence/LIVE-CLOCK-FIRST.json`.

### Segunda ronda natural: alertas reales confirmadas

Aproximadamente a las **17:30 del 09/11/2026**, la segunda consulta automática confirmó los tres desfases y abrió **tres incidencias críticas**, una por DVR, sin duplicados:

| Sucursal | Incidencia | Gravedad | Diferencia en la segunda lectura |
|---|---|---|---|
| 04 | 6 | Crítica | -39600.961 s |
| 05 | 7 | Crítica | 5399.15 s |
| 26 | 5 | Crítica | -39601.843 s |

Los otros cinco DVR habilitados continuaron dentro de 30 segundos. Se comprobó en el ejecutable Windows que las incidencias aparecen en Alertas con sus horas y diferencias, y que seleccionar un DVR afectado muestra automáticamente la advertencia en Grabaciones. No se ejecutó un diagnóstico manual para mostrar ese aviso.

Al aparecer seis incidencias activas en el resumen, se ajustó el espacio vertical de sus filas en ventanas de hasta 780 píxeles de alto. La validación visual final confirmó que las seis primeras incidencias y los indicadores caben en la vista de 960 × 720. La presentación anterior se conserva como evidencia intermedia.

Evidencias: `evidence/LIVE-CLOCK.json`, `CLOCK-CHECKS.json`, `CLOCK-SCHEDULE.json`, `dvr-clock-monitor.png`, `clock-recording-warning.png` y `native-confirmed-final.log`.

## Seguridad, programación y convivencia

El programador usa los bloqueos de dispositivo, las revisiones de autorización y los leases existentes. Mantiene como máximo dos verificaciones simultáneas globales; no crea un proceso de monitoreo paralelo que eluda ese límite. La hora se programa por separado para conservar los 15 minutos aunque el diagnóstico general tenga otro intervalo.

Las fechas de próxima consulta se guardan en PostgreSQL y sobreviven al reinicio. La inscripción de un DVR nuevo no reinicia la programación de los ya existentes. No se habilitan sucursales ni DVR que estaban deshabilitados.

Cada consulta conserva el límite de desafío inicial y una única solicitud autenticada. Un rechazo no dispara otra contraseña ni una alternativa de autenticación. Se respeta una pausa tras rechazos recientes para evitar nuevos intentos del monitor de hora. No se exponen credenciales ni XML arbitrario en mensajes, tablas o evidencias.

## Pruebas

| Verificación | Resultado | Evidencia |
|---|---|---|
| Backend completo, PostgreSQL temporal independiente | 530 aprobadas, 0 fallidas, 0 omitidas | `evidence/regression-final.log` |
| Windows completo, navegador real y base independiente | 170 aprobadas, 0 fallidas, 0 omitidas | mismo registro, bloque Windows |
| Flujo específico de hora: backend, base y presentación | 20 aprobadas | `evidence/focused-clock.log` |
| Ubuntu nativo, red privada y sin acceso a secretos del host | 35 aprobadas | `evidence/NATIVE.json`, `native-tests.tap` |
| Presentación final de hora, alertas y grabaciones | 31 y 15 aprobadas en comprobaciones dirigidas | `evidence/ui-final.log`, `alerts-final.log` |
| Ejecutable final con HTTPS real | 8 comprobaciones aprobadas | `evidence/native-results.json`, `native-confirmed-final.log` |
| API real de hora y referencia NTP | 6 comprobaciones aprobadas; 8 DVR habilitados observados | `evidence/LIVE-CLOCK.json` |

Los grupos dirigidos se superponen; no deben sumarse como pruebas únicas. Se cubrieron los límites exactos de 30/120 segundos, diferencias positivas y negativas, zonas horarias, fechas inválidas, referencia NTP ausente, latencia, saltos del reloj, dos confirmaciones, recuperación, cambio de destino, datos antiguos, concurrencia de dos procesos, conservación de la próxima consulta tras reinicio, pausa global y rechazo de autenticación.

La verificación visual también comprobó el panel principal, las alertas existentes y el historial de grabaciones del DVR 03. No inició diagnósticos nuevos desde Windows ni tráfico directo a los DVR. La captura corresponde a datos reales.

## Despliegue

Release Ubuntu: **`20261109T201521Z-1a6ec058`**.

Paquete backend: 887 archivos, SHA-256 **`00fb92ec77e605bc7580dc6bd0dd3684aac95dc6321a43fda6ade3b8bdeecd5a`**.

Migración aditiva **`017_dvr_clock_monitoring.sql`**: tabla de programación/estado horario, tipo de incidencia/notificación y reconocimiento del trabajo de hora. Las 16 migraciones anteriores mantienen sus sumas originales. Se otorgaron únicamente los permisos necesarios sobre la tabla nueva al rol runtime y lectura al rol de respaldo.

El primer intento de migración utilizó el rol administrativo, que tiene deliberadamente restringido el acceso al esquema. PostgreSQL rechazó la creación y revirtió íntegramente la transacción; se comprobó que seguían existiendo 16 migraciones. La versión anterior se puso nuevamente en funcionamiento. Se corrigió el procedimiento para usar el **rol propietario existente**, con esquema explícito, sin ampliar permisos del administrador. El segundo intento confirmó correctamente la migración 17 y el backend actualizado.

Se completaron respaldos cifrados antes del cambio y después de la migración. Se verificaron backend listo, programador activo, guardián correcto, red y temporizadores de seguridad/respaldo activos y habilitados. Se conservaron límites de CPU/memoria, protecciones de arranque, configuraciones de monitoreo y grabaciones —incluido el perfil del DVR 03—, respaldos anteriores y configuraciones ajenas a esta aplicación.

Evidencias: `MIGRATION.json`, `PREVIOUS-ATTEMPT-ROLLED-BACK.json`, `BACKUP-COMPLETION.json`, `FINAL.json` y `MONITORING-CONTINUITY.json`.

Se preparó una reversión de código compatible que conserva la migración 17 y los historiales. Se verificaron sus archivos de origen y su plan, pero **no se ejecutó la reversión** del despliegue exitoso. No se propone eliminar tablas o datos para volver al código anterior.

## Windows

Ejecutable: **`artifacts/LaPlataITMonitor-6537.exe`**.

SHA-256: **`8c9c200fbeb4344959e6276785382de66449e9eeeb0c33ace038b604da92436d`**.

Tauri con recursos incorporados y política de producción (`__LA_PLATA_DEV__ = false`), compilado con perfil debug. Acceso directo actualizado y aplicación abierta, PID 17120. El resultado visual está disponible en `evidence/dvr-clock-monitor.png`.