# Auditoría posterior al despliegue: canales no verificables

**18/11/2026, captura 14:18:59 de Paraguay (17:18:59 UTC). Solo lectura, sin implementación ni despliegue.**

Se consultó PostgreSQL dentro de una transacción `REPEATABLE READ READ ONLY`, finalizada con `ROLLBACK`, mediante SSH con identidad del servidor verificada. Se examinaron resultados ya guardados, inventario, reglas e incidencias y el código local. No se consultaron DVR, no se cambiaron intervalos, configuración, reglas ni datos. El script se ejecutó en memoria, sin instalar archivos en Ubuntu. Las evidencias e informes se guardaron únicamente en el proyecto local.

## Resultado y variación temporal

Servidor: `6.5.42-channel-metadata`, revisión 29, release `20261118T164403Z-e272b718`; backend activo.

| Indicador | Cierre del despliegue, 13:59:07 PY | Auditoría, 14:18:59 PY |
| --- | ---: | ---: |
| DVR activos registrados | 63 | 63 |
| Canales inventariados | 304 | 304 |
| Señal confirmada | 211 | 211 |
| Pérdida de señal explícita | 23 | 22 |
| No verificables | 70 | **71** |
| Canales con metadatos legacy | 300 | 300 |
| DVR con canales desconocidos | 25 | 25 |

El único cambio por canal es **07/04: `no_video` → `unverified`**, con `resDesc=PAL` en la nueva lectura. No se interpreta como recuperación ni como cámara libre. Su incidencia 66 permanece abierta; su última pérdida explícita guardada corresponde a 17:06:03 UTC. El inventario solicitado de 70 sigue disponible en la captura de despliegue; la fotografía más reciente contiene uno adicional. No se oculta esa diferencia ni se mezclan fechas de ambas capturas.

Hay **17 combinaciones modelo/firmware** entre los 25 afectados. El inventario completo por sucursal, firmware y canal está en [INVENTARIO.md](INVENTARIO.md), [INVENTARIO.csv](INVENTARIO.csv) e `INVENTARIO.json`. `MODELOS.json`/`MODELOS.md` agrupan por modelo y firmware. Las versiones indicadas son las del inventario existente; no se volvió a consultar identidad a los DVR durante esta auditoría.

## Causas identificadas

| Causa en la evidencia guardada | Canales al desplegar → ahora | Sucursales actuales | Interpretación segura | Propuesta / prioridad |
| --- | ---: | --- | --- | --- |
| `resDesc=PAL` | 48 → **49** | 01, 02, 03, 04, 06, 07, 08, 15, 18, 19, 26, 27, 34, 38, 39, 59 | Entrada habilitada, pero PAL no distingue de forma fiable señal presente, entrada configurada o pérdida no expresada. | Mejorar explicación sin reclasificar. Después, revisar el esquema real de la consulta moderna ya programada. |
| `1080P25 Lite` | 1 → 1 | 33 | Formato no incluido en la lista validada del parser. | Validación dirigida del significado de `resDesc` en F1/V3.4.88; cero GET extra si se confirma. |
| `1080P30 Lite` | 3 → 3 | 61 | Mismo límite de interpretación, familia K1. | Validar K1/V4.30.202 de forma independiente. |
| `960*1080(1080PLite)P25` | 6 → 6 | 43, 62 | Variantes M1, con firmwares diferentes. | Validación exacta por modelo/firmware antes de admitirlas como evidencia. |
| `960*1080(1080PLite)P30` | 4 → 4 | 56, 57, 58 | Variantes M1/V4.71.400 y V4.71.411. | Mismo enfoque, sin una regla genérica que acepte cualquier texto HD/Lite. |
| `960*1080(HD1080PLite)P25` | 4 → 4 | 63 | Variante M1/T/V4.83.614. | Validar también esta grafía; no confundir con configuración de compresión. |
| Sin comunicación, sin metadatos de entrada | 4 → 4 | 28, canales 01–04 | El diagnóstico agotó el tiempo en `deviceInfo`; autenticación no comprobada. No llegó a consultar canales en ese ciclo. | **Prioridad operativa independiente: comunicación**, no probar otros endpoints para eludir el fallo. Esperar/validar recuperación por el procedimiento autorizado existente. |
| Deshabilitado explícitamente | 0 → 0 | Ninguna confirmada | No hay `video_input_enabled=false` observado. Los cuatro canales sin metadatos no permiten afirmar habilitación ni deshabilitación. | No declarar canales libres ni deshabilitados por inferencia. |

Las cinco variantes Lite representan **18 canales en ocho DVR y seis combinaciones modelo/firmware**. Son el mejor candidato inicial para reducir desconocidos **sin aumentar solicitudes**, pero todavía no se confirmó que el formato reportado pruebe señal física en cada familia. El máximo potencial teórico de esta línea es 18; no es una reducción demostrada ni autorizada. Sobre esta fotografía, quedarían 53 si todos fueran verificables y no cambiara ningún otro equipo.

El dato de 1080p Lite como capacidad de codificación está documentado para la familia K1, pero una capacidad/configuración no acredita imagen actual. La [ficha oficial DS-7100HGHI-K1, V4.30.200](https://www.hikvision.com/content/dam/hikvision/products/S000000001/S000000132/S000000133/S000000138/OFR000178/M000018278/Data_Sheet/Datasheet-of_DS-7100HGHI-K1_V4.30.200_20211029.pdf) no certifica la semántica de estas respuestas en V4.30.202 ni en otros modelos. Por eso no se amplió la lista de formatos durante esta investigación.

## Qué aportaron los metadatos

- **300 canales reportan `videoInputEnabled="true"`**, sin excepciones entre los que tienen metadatos. Incluyen 211 con señal, 22 con pérdida y 67 desconocidos. La propia evidencia refuta usar habilitación como cámara conectada o sana.
- **`videoFormat=PAL` en los 300**, incluidos los que reportan `NO VIDEO`. Es un formato configurado y no un detector de señal. Debe distinguirse de `resDesc`, donde aparecen PAL, HD720P, Lite o NO VIDEO.
- Los 300 `input_port` conservados coinciden con su número de canal. No se observaron duplicados por transmisión principal/secundaria.
- Los 67 desconocidos con metadatos tienen `reason=resolution_not_validated`; no son campos ausentes, vacíos ni un error global de estructura. Los otros cuatro son desconocidos por comunicación, no por un nuevo formato de resolución.
- `record=null` en estas observaciones legacy: esta consulta no acredita grabación. No invalida resultados de búsquedas de grabaciones guardados por el módulo independiente.
- No hay asociaciones `camera_device_id` en los 304 registros de canal. Esto es una limitación de inventario, no evidencia de ausencia de cámara.

No se confirmó ningún canal libre. Tampoco se confirmó una cámara instalada por el simple hecho de que la entrada esté habilitada. Los estados de señal, habilitación, inventario y grabación deben seguir separados.

## Rutas observadas y alternativas por familia

En los últimos diagnósticos, **62 DVR utilizan `video_inputs`**, correspondiente a `/ISAPI/System/Video/inputs/channels`. El DVR 28 no llegó a una consulta de canales por timeout. No es correcto describir sus cuatro canales como una limitación probada del parser.

Entre la publicación y la captura se guardaron tres reevaluaciones de la ruta moderna: 27 y 65 devolvieron `invalid_response`; 37, `unsupported`. Las restantes rutas preferidas se utilizaron sin forzar nuevas reevaluaciones. No se deduce de una ausencia de intentos que un modelo soporte o no soporte la ruta.

La auditoría del 16/11 conserva además evidencia previa de `invalid_response` en M1 (por ejemplo 01/02) y `unsupported` en F1 antiguo (03). Es evidencia fechada anterior, no una nueva prueba de disponibilidad. El parser moderno actual exige `ChanStatus` como arreglo y bits numéricos; una raíz o tipo distinto podría explicar algunos rechazos, **pero el XML/JSON crudo rechazado no está conservado en estas filas**. No se atribuye una estructura concreta sin verla.

| Prioridad | Familias / muestras candidatas | Método a evaluar posteriormente | Solicitudes adicionales previstas | Condición y riesgo |
| --- | --- | --- | --- | --- |
| 0 | Todos | Explicación derivada de los metadatos y checks actuales | **0** | No cambia señal ni incidencias. Distinguir resolución no validada, comunicación y metadatos ausentes. |
| 1 | 33 F1; 43/56/57/58/62 M1; 61 K1; 63 M1/T | Interpretar únicamente las cinco grafías Lite exactas, con evidencia independiente y pruebas por firmware | **0 por ciclo** | Es una propuesta condicionada; prohibir una aceptación genérica de resoluciones o de configuración. |
| 2 | M1 y familias donde la ruta moderna ya rechaza formato; 27/65 como muestras registradas recientes | Conservar diagnóstico técnico anonimizado de la respuesta moderna **durante su próxima reevaluación existente** y validar el esquema | **0 GET adicionales**, si se aprovecha esa reevaluación | Necesita una implementación posterior de captura limitada; no existe el cuerpo crudo suficiente hoy. No invertir `signal`/`online` ni normalizar tipos ambiguos por intuición. |
| 3 | DVR híbridos con entradas IP efectivamente identificadas, especialmente M1/K1 si corresponde | Consulta agregada `InputProxy/channels/status` | Una GET por DVR y ciclo si se añade; evitar una por canal | Es candidata para entradas digitales, no solución universal para los canales analógicos F1/M1/K1. IDs y conectividad IP no equivalen a imagen útil. No está habilitada como ruta arbitraria en el transporte actual. |
| 4 | F1 antiguos con estado moderno realmente incompatible | Evidencia de eventos explícitos de pérdida/recuperación, solo si el firmware lo permite | No estimada sin una prueba de capacidad | Mantener fuera de la primera mejora: conexiones persistentes, reconexiones y temporalidad añaden complejidad. `inactive` por sí solo no prueba señal. |
| No usar para señal | Todos | `Streaming/channels` o ausencia de grabaciones por movimiento | No procede | Sirven a otros objetivos; streams configurados y grabaciones antiguas no prueban señal actual. |

La [guía ISAPI del fabricante, copia del documento técnico](https://raw.githubusercontent.com/loozhengyuan/hikvision-sdk/master/resources/isapi.pdf) describe `chanStatus` como consulta de estados y `InputProxy/channels/status` para canales digitales. También separa habilitación, estándar de video y descripción de resolución en el esquema de entrada. Esa documentación respalda los candidatos, **no su compatibilidad en los equipos concretos ni una regla para PAL/Lite**. No se ejecutó ninguna de estas alternativas.

Para cualquier alternativa futura: una consulta agregada por dispositivo, destino exacto autorizado, transporte protegido, plazos acotados y caché de compatibilidad por modelo/firmware/destino. Cachear soporte/ruta, nunca resultados de señal para sumar confirmaciones. Preferir reemplazar una ruta por otra validada a ejecutar ambas permanentemente. Si hay contradicción de IDs, tiempos o estados, conservar no verificable. No abrir rutas arbitrarias ni multiplicar sondeos por los 71 canales.

## Incidencias y doble confirmación

Las **22 pérdidas explícitas actuales** tienen `resDesc=NO VIDEO`, incidencia automática activa, `failure_streak=2` y regla asociada al mismo último check. **Cero claves duplicadas** de incidencia de señal activa.

Hay 26 incidencias de señal activas: las 22 anteriores y cuatro previas cuyos canales ahora son desconocidos: **07/04 (66), 59/02 (115), 59/03 (116) y 59/04 (117)**. Las cuatro tienen cero éxitos confirmados y permanecen abiertas. No se justifica cerrarlas porque ahora aparezca PAL. Existen 44 incidencias de señal resueltas conservadas en el historial. El DVR 28 tiene aparte una incidencia de conexión activa (169).

Una simulación local reprodujo el evaluador con los 304 canales de la captura, con y sin los metadatos explicativos: **evidencias idénticas**. Se comprobó que las pérdidas siguen siendo fallas y los desconocidos no se vuelven éxitos. Las reglas siguen exigiendo dos lecturas válidas y consecutivas para apertura y recuperación; no se ejecutó el evaluador contra PostgreSQL ni se modificó ninguna incidencia.

## Explicación de «Comprobación parcial»

La información nueva permite ser más preciso sin cambiar la clasificación:

- **Sucursal 01:** comunicación autenticada, HDD normal, señal 2/8 confirmada; seis entradas habilitadas reportan PAL sin evidencia suficiente de señal. Grabación por separado. No es una sucursal nunca consultada ni una confirmación de seis cámaras ausentes.
- **Sucursal 43:** señal 2/4 confirmada; dos entradas habilitadas reportan `960*1080(1080PLite)P25`, aún no validado. Motivo de parcial: interpretación de formato, no falla de autenticación.
- **Sucursal 28:** sin comunicación confirmada; cuatro canales sin observación de señal reciente. No presentarlo solamente como un problema de resolución ni concluir apagado por falta de comunicación.
- **07 y 59:** una comprobación parcial no sustituye las incidencias confirmadas pendientes de recuperación. Mantener ambas piezas de información.

## Propuesta antes de implementar

1. Priorizar la explicación de causas y la validación dirigida de los 18 Lite, conservando el estado hasta contar con evidencia del modelo/firmware. No reclasificar PAL.
2. Aprovechar reevaluaciones modernas ya previstas para obtener estructura anonimizada, sin adelantar intervalos ni añadir peticiones. Evaluar primero las familias con `invalid_response` antes de diseñar un endpoint nuevo.
3. Tratar comunicación del 28 por el circuito de recuperación existente; no realizar consultas de canales mientras no haya comunicación autenticada.
4. Antes de publicar otra interpretación, probar XML/JSON, PAL, NO VIDEO, habilitación true/false, variantes Lite exactas, campos ausentes y conflictos; exigir ausencia de cambios en confirmaciones/incidencias e historial. Contrastar con evidencia independiente del mismo canal y momento. No usar por sí sola la ficha de capacidad, una grabación antigua o la ausencia de movimiento.

**Resultado de esta etapa: diagnóstico e hipótesis priorizadas, sin reducción demostrada adicional de desconocidos, sin consultas nuevas a los DVR y sin cambios de aplicación o producción.**

Evidencias: `EVIDENCIA.json(.gz)`, hash de transporte en `EVIDENCIA.sha256`, `VALIDACION.json`, inventarios y agrupación por modelos; scripts `audit-readonly.py` y `analyze.cjs`. La captura es consistente en una transacción de lectura y no sustituye un estado en vivo posterior.
