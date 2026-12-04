# Sucursal 07 — investigación de falta de verificaciones

12/11/2026. Investigación de solo lectura desde Ubuntu; sin cambios de backend, base de datos, firewall, programador o DVR.

## Conclusión

El programador está funcionando. La falla se produce **antes de obtener una respuesta ISAPI**: desde Ubuntu no se consigue establecer una conexión TCP con `172.168.107.8:80`, incluso con una prueba ampliada a diez segundos. No se ha determinado si el bloqueo está en la ruta/VPN, una ACL/firewall, la LAN de la sucursal o el servicio HTTP/disponibilidad del equipo. No se afirma que el DVR esté apagado.

No se obtuvo un rechazo de credenciales, un HTTP 404 ni una respuesta XML/JSON incompatible durante estas pruebas. No corresponde cambiar el parser ni intentar otras credenciales para solucionar un fallo que impide establecer la conexión.

## Inventario, permisos y programación

- Dispositivo 14, sucursal 07, `172.168.107.8`, HTTP/80.
- Hikvision DS-7104HGHI-F1, firmware V3.4.88, según inventario.
- Sucursal y dispositivo habilitados; dispositivo activo; credenciales cifradas existentes. No se leyeron ni transmitieron esas credenciales en esta investigación.
- Autorización de destino vigente: protección VPN, `desired_enabled=true`, `applied_enabled=true`, revisión y revisión aplicada 1, sin error de sincronización.
- El conjunto propio nftables `approved_dvr_targets` incluye exactamente la pareja `172.168.107.8` / puerto 80.
- Diagnóstico general configurado a **300 segundos**. Último intento revisado: 11:32:07, siguiente 11:37:07, Paraguay.
- Reloj también a cinco minutos: último intento 11:32:21, siguiente 11:37:21.

`last_outcome=completed` en la agenda significa que el trabajo terminó y guardó su resultado, **no que el DVR respondió satisfactoriamente**. El check general correspondiente terminó con `status=error`, `category=timeout`.

## Cronología real (Paraguay, UTC−03:00)

| Hecho | Fecha/hora |
|---|---|
| Último diagnóstico general satisfactorio almacenado | 12/11/2026 10:27:03 |
| Última consulta de reloj satisfactoria almacenada | 12/11/2026 10:32:16 |
| Primera consulta de reloj no verificable en el período revisado | 12/11/2026 10:37:20 |
| Primer diagnóstico general con timeout en el período revisado | 12/11/2026 10:42:07 |
| Apertura de incidencia automática de conexión | 12/11/2026 10:57:08 |
| Última detección de la incidencia al cierre | 12/11/2026 11:37:11 |

En las últimas 24 horas consultadas había 92 diagnósticos generales normales y cinco con timeout; el reloj tenía 227 lecturas normales y doce no verificables. Son cantidades del instante de consulta, en un sistema con monitoreo activo.

Los checks generales recientes fallan en **`/ISAPI/System/deviceInfo`**, antes de consultar canales o HDD. Ejemplos: check 75780 a las 11:27:11, duración 4008 ms; check 76011 a las 11:32:11, duración 4007 ms. Las lecturas del reloj fallan con `reason=timeout`. Por ello no hay evidencia nueva para mostrar señal, HDD o fecha/hora: “Sin verificar” es el estado adecuado.

La pérdida de respuesta comenzó antes del despliegue de los nuevos mensajes, cuyo arranque fue a las 10:53:41. Este dato no identifica por sí solo la causa física o de red del bloqueo.

## Pruebas de comunicación

Todas limitadas al destino autorizado de la sucursal 07, sin barridos ni contraseñas:

- Ruta observada: `172.168.107.8 via 10.0.111.1 dev ens18 src 10.0.111.140`.
- Conexión TCP/80 desde la sesión SSH: timeout a los 4005 ms. No se llegó a enviar el GET HTTP preparado.
- Conexión TCP/80 con **`laplata-monitor`, UID 999**, el mismo usuario del servicio: timeout a los 4004 ms. No se recibió respuesta HTTP ni se enviaron credenciales.
- Prueba ampliada con ese mismo usuario, sin autenticación: conexión fallida por timeout a los **10011 ms**, límite de diez segundos.
- ICMP limitado a tres paquetes en total: sin respuestas Echo satisfactorias; se recibió “Destination Host Unreachable”. ICMP por sí solo no confirma estado de encendido ni localiza el equipo que filtra el tráfico, y el usuario SSH no equivale al cgroup completo del servicio.

Las pruebas como usuario técnico comparten su identidad para las reglas nftables; no se presentan como procesos dentro del cgroup del backend. Las comprobaciones automáticas reales aportan la evidencia adicional de timeout dentro del servicio existente.

La pertenencia al conjunto autorizado y la configuración aplicada se verificaron sin cambiar reglas. Eso no demuestra que toda la ruta externa o las ACL de otros equipos permitan la conexión.

## Acción recomendada

Infraestructura debe revisar el flujo exacto **origen `10.0.111.140` → destino `172.168.107.8`, TCP/80**, incluyendo ruta de retorno, ACL/VPN y disponibilidad del servicio HTTP en la LAN de sucursal 07. Comparar desde la propia sucursal o desde un cliente ya autorizado permitirá separar un problema de acceso desde Ubuntu de uno del equipo/segmento local.

No conviene aumentar la frecuencia ni cambiar credenciales: la ejecución ya ocurre y no alcanza la autenticación. Ampliar el ensayo a diez segundos tampoco consiguió abrir la conexión. No se recomienda abrir redes completas o desactivar nftables para probar.

Cuando vuelva la comunicación, dejar ejecutar los diagnósticos con evidencia real; la incidencia de conexión debe recuperarse mediante dos verificaciones satisfactorias consecutivas. Con la agenda actual de cinco minutos, el plazo nominal es aproximadamente 5–10 minutos, más ejecución y refresco del panel. No se cerró manualmente ni se eliminó historial.

No se modificó ningún DVR ni se desplegó código. La sesión SSH y la autorización sudo temporal se cerraron al terminar.

## Actualización posterior — 12/11/2026, 12:03 Paraguay

La conexión del DVR 07 se recuperó posteriormente y su incidencia se resolvió automáticamente a las 11:47:08, con dos verificaciones satisfactorias. Esta investigación conserva la evidencia del fallo anterior; no describe el estado actual del equipo recuperado. La validación posterior de la nueva presentación confirmó “DVR en línea”. Véase `../dvr-offline-review/INFORME.md`.
