# Sucursal 01 — por qué no muestra monitoreo del DVR

Revisión de solo lectura en Ubuntu y PostgreSQL, 11/11/2026 a las **17:58 de Paraguay**. No se modificaron configuraciones, habilitaciones, credenciales ni el DVR. No se ejecutó un diagnóstico nuevo: se revisaron los resultados ya almacenados.

## Causa principal confirmada

**El dispositivo está habilitado, pero la sucursal 01 está deshabilitada para monitoreo.** El programador exige que estén habilitados el motor central, la sucursal y el dispositivo. Registrar el DVR y habilitar únicamente el dispositivo no habilita la sucursal automáticamente.

| Componente | Estado observado |
|---|---|
| Motor central | Activo/habilitado |
| Sucursal 01 | **Deshabilitada** |
| DVR, ID 5 | Activo y habilitado |
| Destino IP/puerto | Autorización solicitada y aplicada, revisión 1 coincidente, sin error registrado |
| Credenciales | Configuradas en el servidor; autenticación satisfactoria en la última lectura manual |
| Diagnóstico automático | Configurado a 15 minutos, pero nunca ejecutado para este dispositivo |

El inventario identifica **Hikvision DS-7108HGHI-M1**, firmware **V4.83.610**, dirección `172.168.101.8`, puerto 80, protocolo HTTP, adaptador `hikvision_isapi` y ocho canales registrados.

En `device_monitoring`, `last_attempt_at`, `last_outcome` y `last_error_category` están vacíos. La fecha pendiente antigua no significa que se esté ejecutando: el selector del programador excluye la sucursal deshabilitada. No se encontraron comprobaciones `automatic_isapi` ni `automatic_clock` del DVR 01; por eso el panel no dispone de observaciones automáticas de reloj ni de un estado de monitoreo actualizado.

## El DVR sí entregó información manual

La última verificación guardada es `manual_isapi`, ID 46459, **11/11/2026 17:56:17–17:56:18 de Paraguay**:

- Equipo: estado normal y autenticación satisfactoria.
- Modelo y firmware: identificados.
- HDD: un disco, estado normal informado, capacidad original `953869`, espacio libre `0`. El espacio libre cero no se consideró una falla física.
- Cámaras: canales **01 y 02 con señal**; canales **03–08 sin verificar**, no confirmados como desconectados ni sin video.
- Resultado general: advertencia por información incompleta, no por imposibilidad total de conexión.

Estos son resultados históricos guardados de esa hora; no se presentan como una consulta actual al equipo ni garantizan su estado posterior. Demuestran que en esa comprobación no hubo un rechazo de credenciales o una imposibilidad de comunicación.

## Limitaciones adicionales de diagnóstico

El endpoint moderno `/ISAPI/System/workingstatus/chanStatus?format=json` devolvió un formato que el adaptador clasificó como `invalid_response`. La alternativa `/ISAPI/System/Video/inputs/channels` respondió y permitió verificar señal en los dos primeros canales, pero dejó los otros seis sin evidencia interpretable.

La misma distribución aparece en una verificación anterior del 10/11. Por tanto, habilitar la sucursal solucionaría la falta de ejecución periódica, **pero no garantiza por sí solo que se interpreten los seis canales restantes**. Para determinar su causa exacta hace falta una investigación posterior de la respuesta real anonimizada de canales y sus campos, sin asumir un formato no observado.

Los eventos HDD figuran «No verificables», razón `endpoint_unavailable`. El intento de logSearch duró cero milisegundos y corresponde a la limitación conocida de propagación de `searchLogs` del transporte instalado; no prueba que este modelo carezca de historial ni que el disco esté averiado. La corrección HDD local investigada anteriormente no se desplegó con el cambio de frecuencia horaria.

## Cómo habilitar las comprobaciones desde la aplicación

Con autorización administrativa, abrir **Dispositivos → sucursal 01 → DVR → Monitoreo automático** y pulsar **«Habilitar sucursal»**, confirmando la operación. El dispositivo ya figura habilitado; no hace falta volver a registrarlo ni cambiar su IP o contraseña para resolver este bloqueo concreto.

Esa acción permite que el programador activo atienda sus equipos habilitados y autorizados. Debe comprobarse el primer resultado guardado y su fecha; no se promete que una agenda venza inmediatamente ni se deben habilitar indiscriminadamente otros equipos. El diagnóstico general conservaría sus 15 minutos y las nuevas comprobaciones de reloj usarían cinco minutos, conforme al perfil actual.

**No se realizó esa habilitación durante esta revisión**, porque se solicitó un informe, no un cambio de monitoreo.

## Conclusión

La sucursal 01 no está perdida del inventario ni el DVR está totalmente inaccesible según los últimos datos. Hay dos asuntos distintos:

1. **Monitoreo automático bloqueado por sucursal deshabilitada.**
2. **Compatibilidad parcial de cámaras y eventos HDD**, que requiere investigación específica para completar la información.

Evidencias: `inventory-and-checks.json` y `diagnostic-evidence.json`. Solo contienen los campos de inventario/estado y resultados necesarios; no se exportaron contraseñas, claves ni credenciales cifradas.
