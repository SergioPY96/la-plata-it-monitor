# Etapa 6.5.40 — Alertas separadas de reloj y zona horaria

Fecha de implementación y validación: 10/11/2026.

## Resultado

Se desplegó la política de reloj y zona horaria en Ubuntu y se validó desde la aplicación Tauri de Windows contra la API HTTPS de producción. Las sucursales 04, 05 y 26 muestran el reloj visible y la zona horaria en campos separados. En la lectura mostrada, las tres están dentro del umbral y su zona reportada coincide con UTC-03:00; la aplicación no genera una alerta horaria falsa para ellas.

## Política aplicada

- El reloj visible se compara con la hora de Paraguay. La fecha diferente produce alerta crítica; si la fecha coincide, solo un desfase absoluto mayor a una hora es crítico. Una diferencia de hasta una hora inclusive no alerta.
- La zona horaria reportada se evalúa independientemente frente a `America/Asuncion`/UTC-03:00 y se presenta como «Zona horaria incorrecta» cuando corresponde.
- Cada dimensión conserva confirmación tras dos lecturas, recuperación tras dos lecturas normales e intervalo de 900 segundos. Si no se puede interpretar una lectura, esa dimensión queda «No verificable».
- El monitor informa; no cambia fechas, horas ni configuración del DVR.

## Despliegue Ubuntu

- Release activo: `20261110T185314Z-7e729b7c`.
- Base aislada del monitor: `laplata_monitor_pilot`; migración `018_dvr_timezone_alerts.sql`, esquema 17 → 18. La configuración de monitoreo fue preservada.
- Migración SHA-256: `37fd2ce860b64cbda4e3dc432eb78a0605f989b366308bd5b4540dc3f7c43d7e`.
- Servicio `la-plata-it-monitor-pilot.service`: activo y habilitado. También están activos/habilitados el servicio de red del piloto, el temporizador guardián y el temporizador de respaldos.
- Salud: `ready=true`, planificador activo y TLS verificado. El guardián informó `ok=true`, sin razones de bloqueo.
- Nginx, PostgreSQL, SSH, unidades endurecidas y configuración de red ajena al piloto pasaron las comparaciones de integridad del procedimiento final.
- La migración/reconciliación reutilizó las dos comprobaciones almacenadas por dispositivo; no modificó el historial de checks, no hizo solicitudes de red a dispositivos y no escribió configuración de DVR (`networkRequests=0`, `deviceConfigurationWrites=0`).
- Estado final del servidor se verificó con `server.py final` y `server.py publish`.

La primera activación del release se detuvo por el guardián porque la aprobación persistente estaba vinculada a la revisión crítica anterior. No se desactivó ni debilitó el guardián. Tras alinear la autorización persistente al nuevo release y comprobar `ok=true`, el procedimiento idempotente completó el despliegue y la verificación final. La migración ya aplicada se reconoció como tal; no se ejecutó una segunda vez.

## Sucursales 04, 05 y 26

La reconciliación del esquema usó las comprobaciones existentes y dejó reloj y zona en nivel normal, sin abrir eventos nuevos para estos tres equipos. Los incidentes históricos de tipo `clock` quedaron resueltos en la base:

| Sucursal | Estado confirmado | Diferencia de la lectura mostrada en Windows | Zona reportada / esperada | Incidente horario histórico |
|---|---|---:|---|---|
| 04 | Reloj dentro del umbral; zona correcta | −1,364 s | UTC-03:00 / UTC-03:00 | Resuelto 10/11/2026 11:17:03 (Paraguay) |
| 05 | Reloj dentro del umbral; zona correcta | −21,386 s | UTC-03:00 / UTC-03:00 | Resuelto 10/11/2026 11:32:05 (Paraguay) |
| 26 | Reloj dentro del umbral; zona correcta | −1,367 s | UTC-03:00 / UTC-03:00 | Resuelto 10/11/2026 11:31:57 (Paraguay) |

Las diferencias son el desfase observado por el backend para esas lecturas y pueden crecer hasta la próxima comprobación. La hora visible se presenta en Paraguay; el offset de zona se muestra como un dato separado.

Al cierre también figuraban incidencias horarias abiertas en otras sucursales: zona horaria en 12 y 18, y reloj en 16 y 17. Se conservaron; no se inspeccionaron ni se cerraron sin evidencia. El monitoreo normal determinará su recuperación con las lecturas siguientes.

## Validación Windows / Tauri

- La aplicación `LaPlataITMonitor-6540.exe` se inició como cliente de producción y consultó `https://10.0.111.140:9443` usando la autorización local existente.
- `deployment/linux/production-6540/test-native.cjs`: **4 comprobaciones aprobadas**: producción sin modo desarrollo; estado independiente de reloj/zona para 04, 05 y 26; filas de la tabla coincidentes con la API; cero tráfico a DVR, cero diagnósticos/configuraciones y cero errores JavaScript.
- Diferencias y estados de la respuesta autorizada quedaron registrados en `evidence/native-results.json`; captura de pantalla en `evidence/clock-policy-6540.png`.
- El primer intento del guion automatizado encontró la tabla de incidencias oculta porque no abrió su pestaña. Se corrigió el guion para navegar a esa vista y el reintento pasó. Se conservó el registro inicial como evidencia de un fallo del harness, no de la aplicación.
- Acceso directo del escritorio actualizado a `LaPlataITMonitor-6540.exe`; copia reversible del acceso anterior en `evidence/shortcut-before.lnk`.
- SHA-256 del EXE: `099a3921e13ae42cc2f01e3daf20a3068b859442d1195d3e19d936fe94cd17cb`.

## Pruebas de código y paquete

- Pruebas backend sobre PostgreSQL temporal: **542 aprobadas, 0 fallidas**.
- Pruebas desktop/frontend: **174 aprobadas, 0 fallidas**; prueba específica de reloj: **8/8**.
- Compilación Tauri offline: correcta; el ejecutable abrió y cerró normalmente.
- Prueba nativa Ubuntu 24 / Node.js 24 / PostgreSQL 16, red privada y base temporal independiente: **47/47**, sin tráfico a DVR; entorno temporal eliminado.
- Paquete Linux 6.5.40: 888 archivos del manifiesto verificados, sin secretos/configuración privada y con migración 018. SHA-256 ZIP: `6cc174324d469b24810eb3c68b56a7413065e81144f2a2e75c5d8d620ba5da2c`.

## Alcance y reversión

No se habilitaron dispositivos nuevos ni se ejecutaron diagnósticos manuales. La configuración existente del planificador se conservó; el servicio mantiene su planificador activo. No se consultó ni modificó ningún DVR durante el despliegue o la prueba Tauri.

Para revertir el cliente, restaurar `evidence/shortcut-before.lnk` al escritorio. Para volver al backend anterior, utilizar el procedimiento de rollback del release preservado en `/var/lib/la-plata-it-monitor-pilot/production-6540/rollback/`; conservar el esquema 18 porque la migración ya fue aplicada y el rollback de aplicación no elimina datos ni migraciones.
