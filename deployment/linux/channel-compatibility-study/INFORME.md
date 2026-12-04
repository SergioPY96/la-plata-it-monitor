# Canales no verificables: diagnóstico técnico y propuesta

**16/11/2026, captura 14:55:47 Paraguay. Etapa de investigación, sin despliegue.**

Se revisaron PostgreSQL mediante transacciones READ ONLY, el código local y documentación técnica. No se ejecutaron nuevas consultas a DVR, ni se modificaron Ubuntu, PostgreSQL, intervalos, credenciales o incidencias. Solo se crearon evidencias y simulaciones locales.

## Resultado real

| Indicador | Resultado |
| --- | ---: |
| DVR activos registrados examinados | 63 |
| Canales reportados | 304 |
| Señal confirmada | 213 |
| Sin video reportado | 23 |
| No verificables | **68** |
| DVR con algún canal no verificable | **25** |
| Combinaciones modelo/firmware entre los afectados | 17 |
| Últimos checks dentro de su ventana de vigencia | 63 |

Inventario completo de los 25 afectados, con sucursal, modelo, firmware y números de canal: **[INVENTARIO.md](INVENTARIO.md)** / `INVENTARIO.csv`. Los 63 DVR y sus rutas observadas están en `TODOS-DVR.csv`; el detalle de consultas por sucursal en `RUTAS.json`.

Sucursales con canales desconocidos: **01, 02, 03, 04, 06, 07, 08, 15, 18, 19, 26, 27, 28, 33, 34, 38, 39, 43, 56, 57, 58, 59, 61, 62 y 63**. El inventario es una fotografía nueva: no equivale al número de sucursales en estado parcial. Algunos equipos tienen simultáneamente pérdidas de señal confirmadas y canales desconocidos.

Los números 213/23 representan señal o ausencia de video del **canal**, no una certificación de instalación física ni de grabación. Hay 304 canales registrados y **cero asociaciones `camera_device_id`**. Esto significa falta de asociación de inventario; no significa que no haya cámaras instaladas. No puede identificarse un canal libre por ese dato.

## Causa y rutas actuales

Los **63 últimos diagnósticos utilizan `video_inputs`**, ruta `/ISAPI/System/Video/inputs/channels`. La consulta moderna inicial es `/ISAPI/System/workingstatus/chanStatus?format=json`; se recurre a la legacy ante incompatibilidad o formato inválido.

El parser legacy acepta como señal solamente los formatos ya validados: `HD720P25`, `HD720P30`, `1280*720(HD720P)P25` y `1280*720(HD720P)P30`. `NO VIDEO` se interpreta como ausencia de señal; un valor vacío, ausente o desconocido queda no verificable. No existe una regla «cualquier texto implica cámara funcionando».

**La respuesta normalizada descarta `resDesc`, `videoInputEnabled` y otros detalles originales.** Por eso no se puede reconstruir desde PostgreSQL qué valor concreto provocó cada uno de los 68 desconocidos. No está demostrado que todos sean PAL, canales sin uso, cámaras desconectadas ni consultas incompatibles.

Las últimas 24 h tienen **6.633 diagnósticos generales**, media **243,79 ms**, p95 **546 ms** y **17.298 intentos lógicos**. Para señal:

| Ruta / resultado | Intentos 24 h | Media | p95 |
| --- | ---: | ---: | ---: |
| Legacy reconocida | 6.629 | 84,71 ms | 167 ms |
| Legacy timeout | 3 | 4.008 ms | 4.008 ms |
| Moderna, respuesta no interpretable | 642 | 85,58 ms | 131,95 ms |
| Moderna, no compatible | 620 | 76,56 ms | 139 ms |

Una respuesta moderna inválida **no demuestra que el DVR carezca de esa función**: puede requerir otro esquema XML/JSON. Deben examinarse sus campos antes de modificar el parser. Tampoco prueba que el endpoint esté disponible en cada ciclo: los sondeos se espacian por caché.

### Posibles limitaciones del parser

- `modernChannels()` exige una raíz `ChanStatus` en forma de arreglo y bits numéricos 0/1. No admite automáticamente booleanos o cadenas.
- En una fixture sintética, `enable=false` booleano no se reconoce como habilitación y puede quedar ignorado. No hay evidencia de que esa estructura sea la respuesta real de los 63 DVR examinados: todos usan la alternativa legacy.
- En legacy no se conserva el campo de habilitación. Un canal administrativamente deshabilitado y otro cuyo formato no se reconoce pueden terminar ambos como desconocidos.
- `/ISAPI/Streaming/channels` ya se usa como alternativa de **inventario durante detección**, no como prueba de señal. Sus transmisiones principal/secundaria no son dos cámaras.

`probe-parser.cjs` verificó siete fixtures y rechazo de un HTTP 200 con objeto vacío, sin red ni bases. `PARSER-OBSERVADO.json` registra las observaciones del parser actual. Son pruebas de investigación, no implementación de un clasificador nuevo.

## Separación de estados y evidencia mínima

| Situación | Evidencia necesaria | No utilizar como sustituto |
| --- | --- | --- |
| Entrada con señal | Estado de señal explícito o resolución de entrada validada para ese firmware | HTTP 200, nombre de canal, stream configurado o presencia de grabaciones antiguas. |
| Cámara esperada con pérdida de señal | Pérdida explícita más identificación de que el canal debe tener cámara; conservar doble confirmación | Canal sin asociación de inventario, ausencia de movimiento o stream no abierto. |
| Canal deshabilitado | Campo administrativo explícito, semántica validada y observación reciente | `NO VIDEO` o `online=false` por sí solos. |
| Canal libre | Evidencia explícita de ocupación/no asignación cuyo significado esté validado | `videoInputEnabled=false`, que puede significar solo deshabilitado; falta de registros o de asociación local. |
| No verificable | Campos insuficientes, formato desconocido, conflicto, consulta fallida o limitación | No convertirlo a Normal para reducir el contador. |

Los datos actuales **no permiten confirmar nuevos canales libres**. Una habilitación verdadera tampoco confirma señal. La existencia de señal no prueba grabación. Un canal deshabilitado puede tener una cámara físicamente conectada; esos conceptos deben permanecer separados.

## Métodos candidatos, por prioridad

### A. Aprovechar la respuesta actual, sin añadir consultas por ciclo

Conservar por canal un conjunto limitado de campos de la respuesta ya obtenida: resolución reportada, habilitación cuando exista, fuente, fecha y motivo de interpretación. No guardar XML completo, credenciales ni direcciones de cámaras en metadatos de interfaz.

Después, validar por pareja modelo/firmware la semántica de esos campos y ampliar únicamente los formatos de señal comprobados. PAL, nuevas resoluciones y cualquier indicador ambiguo permanecen no verificables hasta disponer de evidencia. Preservar primero la información puede explicar muchos casos **sin añadir otro GET**, pero todavía no se conoce cuántos resolvería.

La documentación oficial del [SDK Web 3.0 de Hikvision, secciones 5.2.5–5.2.6](https://open.hikvision.com/fileserver/resourcedocsonline/Web3.0_%E6%8E%A7%E4%BB%B6%E5%BC%80%E5%8F%91%E5%8C%85%E7%BC%96%E7%A8%8B%E6%8C%87%E5%8D%97_20201102162751.pdf) distingue información analógica de digital y presenta campos de habilitación y estado. Su existencia documental no demuestra que estos firmwares los devuelvan ni que habilitación signifique cámara conectada.

### B. Revisar el esquema real de `chanStatus`

La ruta ya está permitida por el transporte y se sondea bajo la política actual. Capturar de forma anonimizada la estructura de una respuesta rechazada por cada familia relevante permitirá distinguir incompatibilidad real de un parser demasiado restrictivo.

Solo normalizar booleanos/cadenas o raíces alternativas comprobadas; rechazar contradicciones, IDs repetidos y formatos ambiguos. No invertir el significado de `signal` o `online` por intuición. En el contrato actualmente validado, `signal=1` indica pérdida; un campo con el mismo nombre en otro esquema exige comprobación propia.

### C. Consultas agregadas de canales digitales, si corresponden

La guía general ISAPI del fabricante describe `/ISAPI/ContentMgmt/InputProxy/channels/status` para estado de entradas digitales. [Guía ISAPI, copia técnica del documento del fabricante, sección 15.2.17](https://raw.githubusercontent.com/loozhengyuan/hikvision-sdk/master/resources/isapi.pdf).

Es un candidato para DVR híbridos/NVR con entradas IP; **no una solución universal para entradas analógicas F1/M1/K1**. `online` puede acreditar conectividad de la entrada remota, sin certificar imagen útil ni grabación. Se necesita comprobar IDs, alcance y significado de los campos en cada modelo. No está probado en estos equipos durante esta investigación y el transporte actual no debe abrir rutas arbitrarias para consultarlo.

### D. Streaming y eventos

- Mantener `Streaming/channels` para topología y detección. No clasificar señal por una resolución configurada ni por streams 101/102 existentes.
- No utilizar un GET de **configuración de alarma** de pérdida de video como si fuera estado físico actual.
- Un flujo de eventos podría aportar avisos explícitos, pero exige un consumidor acotado, reconstrucción tras reconexión y evidencia por canal. `inactive` no basta para declarar cámara sana. No se propone abrir 63 conexiones persistentes en esta etapa.
- No se requieren snapshots ni descarga/decodificación de video para el primer enfoque. Una imagen negra tampoco distinguiría inequívocamente falta de cámara.

## Modelos y validación dirigida

No conviene asignar un método por el nombre comercial únicamente: entre los afectados hay **17 combinaciones modelo/firmware**. Como primer conjunto representativo se propone 01 (M1 de ocho entradas), 03 (F1 antiguo), 08 (K1 de ocho) y 26 (K1 de dieciséis). Otras versiones deben validarse antes de extenderles una semántica nueva.

La siguiente fase debería recoger únicamente campos de lectura necesarios en esos representantes, de uno en uno, mediante el transporte protegido, destinos registrados, credenciales cifradas y aprobación de servidor vigentes. No se realizaron esas consultas nuevas aquí. Primero debe comprobarse el transporte y el presupuesto total; no se deben usar comandos directos que eludan los controles existentes ni barridos por subred.

## Caché y detección de cambios reales

La corrección de igualdad semántica JSONB está presente en el código. La caché de identidad dura una hora y la de rutas seis; **no almacena los estados de señal ni de HDD para reutilizarlos como lecturas nuevas**. Aunque elija una ruta preferida, el adaptador consulta sus canales en cada ciclo.

La evidencia incluye doce ejemplos recientes de cambios con `identity_hit=true`, `preferred_channels=true` y consultas frescas. Por ejemplo, el dispositivo de la sucursal 07 alternó resultados de canales mientras la caché estaba caliente; no se atribuye esa inestabilidad a una causa física concreta. Hay recuperaciones de señal observadas también en otros dispositivos. Esto confirma que la caché no congela esos resultados; no certifica la semántica de campos que hoy se descartan.

Una caché de compatibilidad futura puede omitir sondeos incompatibles y conservar la ruta que funciona; no puede conservar una respuesta sana para confirmar fallas o recuperaciones. Sus claves deben incluir dispositivo, destino, revisión de credenciales, identidad/firmware y tipo de recurso. Las negativas deben vencer; autenticación, timeout y respuesta inválida no deben almacenarse automáticamente como incompatibilidad definitiva.

Si cambia la lista de canales se debe volver a comprobar la identidad/topología sin borrar asociaciones existentes. La incorporación de un método alternativo debe fusionar evidencia por ID, no reemplazar todo el resultado si un canal falla, ni borrar una pérdida explícita mediante datos de configuración de otro endpoint.

## Coste adicional y programador

Situación real: **276 trabajos generales/h**, dos cupos y separación de inicio de un segundo. Hay un único DVR afectado a cinco minutos (07); los otros 24 afectados están a quince. No se cambió ningún intervalo.

| Estrategia hipotética | Consultas adicionales/h |
| --- | ---: |
| Conservar/interpretar campos del GET actual | **0** |
| Un sondeo de compatibilidad cada seis horas para los 25 afectados | 4,17, además del sondeo inicial |
| Un GET agregado de estado fresco por ciclo en los 25 afectados | **108** |
| Un GET por cada canal desconocido en cada ciclo | **280** |

El sondeo cada seis horas detecta compatibilidad, **no reemplaza** los GET frescos de estado. Para resolver automáticamente un canal en cada ciclo, debe existir información fresca en la ruta primaria o en una alternativa ejecutada en ese ciclo.

Con una latencia hipotética comparable al GET legacy, 108 consultas añadirían unos 9,1 s/h de ocupación. **No es una medición del endpoint alternativo**, aún no probado. Con 4 s por consulta serían 432 s/h, seis puntos porcentuales de los dos cupos; con 8 s lógicos serían doce puntos. Digest puede implicar dos intercambios, cada uno sujeto al timeout de transporte; el límite total general sigue siendo 20 s.

Por canal, el extremo de 8 s implicaría 2.240 s/h, aproximadamente 31,1% de la capacidad de dos cupos. Un DVR con seis canales desconocidos podría necesitar 24–48 s solo para esas consultas, superando el límite general. Por eso **no se recomienda un barrido por canal en cada ciclo**.

Preferir lista agregada, presupuesto explícito de consultas y tiempo restante; omitir una alternativa opcional si no hay margen para las comprobaciones obligatorias. No subir concurrencia, cambiar intervalos ni perjudicar reloj/grabaciones para completar una función opcional.

Estos números son cálculos de coste y límites, no una prueba nativa de carga del mecanismo nuevo. La carga efectiva y el tamaño de respuesta deberán medirse antes de habilitarlo.

## Validación y criterios antes de implementar/desplegar

1. Obtener muestras mínimas anonimizadas por familia con campos de habilitación, resolución y estado; contrastar canales conocidos con el DVR/iVMS o inventario físico.
2. Fixtures XML/JSON de 4/8/16 canales; libres explícitos, deshabilitados, pérdidas reales, ausencia de campos, tipos booleanos/números/cadenas, IDs duplicados y respuestas incompletas. Un HTTP 200 vacío debe seguir fallando.
3. Probar cambio real de señal con caché caliente, renovación de una/seis horas y desconexión/reconexión; ninguna muestra antigua cuenta como una nueva confirmación.
4. Mantener separación de actividad, señal y grabación. Ausencia por movimiento no acredita canal libre.
5. Canales libres/deshabilitados confirmados no deben abrir nuevas incidencias de señal. Las existentes no deben cerrarse por asumir recuperación: conservarlas hasta evidencia o un cambio de aplicabilidad justificado y auditado. No reescribir checks históricos.
6. Comparar por los mismos canales: desconocidos resueltos con evidencia, desconocidos restantes, pérdidas preservadas, falsos positivos/negativos contrastados, operaciones, media/p95, timeouts y retraso de reloj/grabaciones.
7. Validar los estados actuales de consulta y las reglas de dos observaciones sin cambios. Mantener parciales cuando falte información y Normal solo en su alcance comprobado.

## Antes/después y dictamen

**Antes: 68 desconocidos en 25 DVR. Después de esta investigación: los mismos datos, sin reclasificación ni despliegue.** No se promete resolver los 68 ni se publica una tasa de precisión que no se midió contra cámaras reales. No se generaron incidencias nuevas por esta investigación.

La oportunidad más segura es recuperar la información descartada de la consulta actual y revisar las respuestas modernas inválidas; luego, si la evidencia lo justifica, añadir un método agregado por familia. **Todavía no existe evidencia suficiente para clasificar automáticamente esos canales como libres o para habilitar un endpoint alternativo en los 63 DVR.**

Etapa 1 entregada. Etapa 2 queda como propuesta sujeta a validación; no se modificó el adaptador ni se desplegó una versión nueva.

Evidencias: `EVIDENCIA.json`, `RUTAS.json`, inventarios, `CALCULOS.json`, `PARSER-OBSERVADO.json`, `probe-parser.cjs` y `SHA256.json`. No contienen contraseñas, tokens, XML crudo ni playbackURI. Los documentos técnicos generales no garantizan compatibilidad de un firmware concreto.
