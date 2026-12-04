# Auditoría de canales ISAPI — actualización del 19/11/2026

**Captura: 19/11/2026 13:44:44 Paraguay (16:44:44 UTC). Solo lectura.** Backend `6.5.42-channel-metadata`, revisión 29, release `20261118T164403Z-e272b718`, activo al consultar.

Se analizaron los 63 DVR y 304 canales mediante PostgreSQL en una transacción `REPEATABLE READ READ ONLY`, finalizada con `ROLLBACK`. Se usaron exclusivamente comprobaciones ya almacenadas después del despliegue. No se hicieron consultas a DVR, cambios de intervalos, escrituras PostgreSQL, modificaciones de incidencias ni despliegues. Los scripts e informes nuevos son locales; el script remoto se ejecutó en memoria, sin instalar archivos. Las capturas previas se conservaron.

## Resultado y comparación temporal

| Indicador | Despliegue 18/11 13:59 PY | Auditoría 18/11 14:18 PY | Nueva captura 19/11 13:44 PY |
| --- | ---: | ---: | ---: |
| DVR registrados activos | 63 | 63 | 63 |
| Canales | 304 | 304 | 304 |
| Con señal confirmada | 211 | 211 | **214** |
| Pérdida de señal explícita | 23 | 22 | **21** |
| No verificables | 70 | 71 | **69** |
| Con metadatos legacy | 300 | 300 | **304** |

Los 70 mencionados en la solicitud corresponden a la fotografía del despliegue. Las diferencias no se presentan como un efecto del parser:

- **28/02 y 28/04**: ayer no había comunicación; hoy hay autenticación y `resDesc=HD720P25`, con señal confirmada. **28/01 y 28/03** ahora aportan metadatos, pero reportan PAL y siguen desconocidos.
- **56/03**: de NO VIDEO a `1280*720(HD720P)P25`; señal confirmada, recuperación todavía pendiente de segunda lectura satisfactoria en esta captura.
- **07/04**: desde el cierre del despliegue pasó de NO VIDEO a PAL; no se confirmó recuperación. Ese cambio ya estaba presente en la auditoría anterior.

Hay **25 DVR afectados y 17 combinaciones modelo/firmware**. Las 63 observaciones están dentro de la ventana de vigencia que usa el código para su intervalo; no son estados en vivo. Los últimos diagnósticos terminaron entre 13:29:48 y 13:44:42 de Paraguay. Todos muestran comunicación autenticada y HDD normal dentro del alcance observado, lo cual no certifica grabación.

Inventarios completos: [por sucursal y canal](INVENTARIO.md), [CSV](INVENTARIO.csv), [por modelo y firmware](MODELOS.md). Las versiones de modelo/firmware proceden del inventario existente: no se interrogó nuevamente a los equipos para identificarlos.

## Tabla de causas

| Causa documentada | Canales actuales | Sucursales | Qué permite concluir | Propuesta de menor costo |
| --- | ---: | --- | --- | --- |
| `resDesc=PAL` | **51** | 01, 02, 03, 04, 06, 07, 08, 15, 18, 19, 26, 27, 28, 34, 38, 39, 59 | Habilitación conocida; señal no demostrada por un formato ambiguo. No confirma canal libre o cámara conectada. | Explicar el motivo ahora con datos existentes; evaluar la consulta moderna ya programada, sin reclasificar PAL. |
| `1080P25 Lite` | 1 | 33 | Formato no incluido en la lista validada del parser. | Validar su semántica en F1/V3.4.88; cero GET extra si la evidencia permite interpretarlo. |
| `1080P30 Lite` | 3 | 61 | Misma limitación, en K1/V4.30.202. | Validación separada por esta familia y versión. |
| `960*1080(1080PLite)P25` | 6 | 43, 62 | Variante no validada en dos firmwares M1. | Validar únicamente la grafía y perfiles comprobados. |
| `960*1080(1080PLite)P30` | 4 | 56, 57, 58 | Variante no validada en M1/V4.71.400 y V4.71.411. | Igual criterio; no aceptar cualquier texto Lite/HD. |
| `960*1080(HD1080PLite)P25` | 4 | 63 | Variante M1/T/V4.83.614. | Validar ese perfil sin trasladar automáticamente conclusiones de otros modelos. |
| Sin metadatos por falta de comunicación | **0 ahora; 4 ayer** | 28 | La comunicación se recuperó. Dos entradas continúan ambiguas por PAL. | No investigar nuevos endpoints para explicar un timeout ya recuperado; mantener el diagnóstico de conexión independiente. |
| Canal deshabilitado explícitamente | **0 observados** | Ninguna confirmada | No hay `video_input_enabled=false` en la captura. | No inferir deshabilitación, canal libre o ausencia física. |

Las variantes Lite suman **18 canales, ocho DVR y seis combinaciones modelo/firmware**. Son el primer candidato para una mejora sin aumentar peticiones. El máximo potencial de esa línea es pasar de 69 a 51 desconocidos si todos se validaran y no cambiaran otros equipos; **no es una reducción demostrada ni una autorización para reclasificarlos**.

## Habilitación, configuración y señal: evidencia real

- Los **304 canales reportan `videoInputEnabled="true"`**, incluidos los 21 con NO VIDEO y los 69 desconocidos. Habilitado no significa sano ni cámara instalada.
- `videoFormat=PAL` aparece en los **304**, incluidos los que tienen HD720P, Lite y NO VIDEO en `resDesc`. Ese campo es configuración/estándar de video, no evidencia de señal. `resDesc` y `videoFormat` no deben confundirse.
- Los 69 desconocidos tienen `reason=resolution_not_validated`: en esta captura no se deben a campos vacíos, metadatos perdidos ni error global de estructura.
- Los `input_port` guardados coinciden con los números de los 304 canales. No se observaron duplicados por transmisiones principal/secundaria.
- El endpoint legacy informa `record=null` en estas filas. No prueba grabación y tampoco invalida resultados de búsquedas de grabaciones almacenados por el módulo independiente.
- No existe evidencia nueva que permita declarar canales libres. La falta de asociación de una cámara en el inventario tampoco permite esa conclusión.

## Consultas existentes y alternativas por familia

Los **63 últimos diagnósticos utilizan `video_inputs`**, ruta `/ISAPI/System/Video/inputs/channels`. Su lectura normal sigue aportando evidencia nueva; la caché recuerda compatibilidad/ruta, no convierte una señal antigua en una comprobación nueva.

Los registros desde el despliegue contienen **252 reevaluaciones modernas ya ejecutadas por el sistema**: 129 intentos clasificados `invalid_response` en 32 DVR y 123 `unsupported` en 31 DVR. Se analizaron esos registros; esta auditoría no generó tales consultas.

| Grupo representativo afectado | Evidencia guardada de `chanStatus` | Próximo método a investigar | Costo adicional previsto |
| --- | --- | --- | --- |
| M1: 01/V4.83.610, 02/V4.75.000, 04/V4.71.400, 18/V4.70.170 | Respuesta no interpretable | Conservar estructura anonimizada durante la próxima reevaluación existente y comprobar raíz, tipos, IDs y semántica de bits. | **0 GET extra** si se aprovecha la reevaluación actual. |
| K1: 08/V4.30.204, 26/V4.30.301, 61/V4.30.202 | Respuesta no interpretable | Misma revisión por perfil; primero datos existentes y variantes Lite del 61. | **0 GET extra** en ese enfoque. |
| M1/M1-T: 43, 56–58, 62, 63 | Respuesta no interpretable y resoluciones Lite legacy | Priorizar las grafías exactas; después revisar el esquema moderno si hace falta. | **0 GET extra** para ampliar interpretación una vez validada. |
| F1/N 06/V4.30.120; F1 27/34/V4.30.120 | Respuesta no interpretable | No tratarlos como incompatibles solo por familia: examinar el formato recibido cuando la reevaluación ya ocurra. | **0 GET extra** si no se adelanta el sondeo. |
| F1 antiguos: 03/28/59 V3.4.1, 07/15/33/38 V3.4.88, 19 V3.4.84, 39 V3.4.81 | Función no compatible | Mantener legacy; validar Lite del 33. Otros estados agregados solo después de confirmar capacidad. | **0** para interpretación; una alternativa nueva sería una consulta agregada por DVR, no por canal. |

`invalid_response` no demuestra incompatibilidad definitiva: el parser moderno actual exige `ChanStatus` como arreglo y bits numéricos. Pero los cuerpos crudos rechazados no están guardados en esta evidencia; no se puede afirmar que una raíz o conversión concreta resolverá el problema. Una respuesta HTTP satisfactoria tampoco confirma señal.

Para equipos híbridos con entradas IP **efectivamente identificadas**, una consulta agregada candidata es `/ISAPI/ContentMgmt/InputProxy/channels/status`. No es una solución universal para las entradas analógicas de estos DVR. Si se añadiera, costaría una petición por DVR/ciclo, no una por canal; no se habilitó ni probó en esta etapa. El transporte actual no admite rutas arbitrarias y cualquier ampliación deberá conservar su lista autorizada y protección SSRF.

`Streaming/channels` debe seguir siendo una fuente de topología/configuración, no prueba de señal. Las grabaciones por movimiento o antiguas no sirven para declarar un canal libre ni para certificar señal actual. Los eventos en vivo quedan detrás de las alternativas anteriores: añaden conexiones persistentes, reconexiones y manejo temporal; `inactive` no confirma una cámara sana.

Referencias técnicas utilizadas en la investigación previa: [guía ISAPI del fabricante, copia técnica](https://raw.githubusercontent.com/loozhengyuan/hikvision-sdk/master/resources/isapi.pdf), que distingue estados agregados y entradas digitales, y [ficha oficial DS-7100HGHI-K1](https://www.hikvision.com/content/dam/hikvision/products/S000000001/S000000132/S000000133/S000000138/OFR000178/M000018278/Data_Sheet/Datasheet-of_DS-7100HGHI-K1_V4.30.200_20211029.pdf), que documenta Lite como capacidad de codificación. **Ninguna de esas referencias prueba la semántica de señal en los firmwares concretos observados.**

## Incidencias y recuperación

- **21/21 pérdidas explícitas** tienen incidencia automática activa, `failure_streak=2` y regla ligada al mismo último check. No hay claves duplicadas de incidencias de señal activas.
- Hay **26 incidencias de señal activas**: las 21 anteriores, cuatro asociadas a canales ahora desconocidos y una recuperación pendiente.
- **07/04 (66) y 59/02–04 (115–117)** permanecen activas, con cero éxitos confirmados. PAL no justifica cerrarlas.
- **56/03 (188)** muestra señal y `success_streak=1`, con evento `recovery_pending`. La aplicación conserva correctamente la incidencia hasta una segunda lectura satisfactoria; no debe cerrarse manualmente para reducir el contador.
- Se conservan **46 incidencias de señal resueltas**, dentro de 72 registradas históricamente. La diferencia de totales respecto de ayer refleja actividad del monitoreo; no se ejecutaron aperturas, cierres ni reevaluaciones durante esta auditoría.

Un análisis local con el evaluador existente comparó los 304 canales con y sin sus metadatos: las evidencias de señal/incidencia resultaron idénticas. Se verificaron correspondencia de IDs, doble confirmación de fallas y ausencia de duplicados. No se llamó al evaluador contra la base ni se modificó su código.

## Mejor explicación de «Comprobación parcial»

La información permite describir la cobertura, sin cambiar las reglas de estado:

- **01:** comunicación autenticada y HDD normal; dos canales con señal y seis entradas habilitadas con PAL no concluyente. No presentar seis cámaras desconectadas ni seis canales libres.
- **43:** comunicación y HDD comprobados; dos canales con señal y dos con `960*1080(1080PLite)P25` no validado. El motivo es interpretación de formato, no falta de consultas.
- **28:** recuperó comunicación; dos canales con señal y dos con PAL sin evidencia suficiente. Ya no corresponde reutilizar el timeout de ayer como su estado actual.
- **07, 56 y 59:** mostrar por separado cobertura parcial, fallas confirmadas y recuperación pendiente. Una observación parcial no borra una incidencia que requiere confirmación.

## Propuesta priorizada antes de implementar

1. **Cero consultas nuevas:** mejorar textos derivados de metadatos y validar las cinco grafías Lite exactas por modelo/firmware, con evidencia independiente del mismo canal y momento. Mantener PAL como no verificable.
2. **Aprovechar consultas existentes:** capturar solo estructura y valores permitidos de las respuestas modernas rechazadas en su próxima reevaluación ya programada. Es una implementación futura, no un dato disponible hoy. No adelantar vencimientos ni hacer un barrido.
3. **Solo si lo anterior no basta:** validar una ruta agregada por dispositivo y tipo de entrada. Después de demostrar compatibilidad, preferir sustituir la ruta elegida antes que consultar ambas siempre. Cachear compatibilidad, nunca salud para sumar confirmaciones.
4. Exigir pruebas de regresión con PAL, NO VIDEO, campos ausentes, habilitación verdadera/falsa, variantes Lite exactas, tipos XML/JSON, conflictos y IDs duplicados. Mantener desconocido ante contradicción. Verificar que ninguna recuperación se confirme con información almacenada o meramente configurada.

**No se implementó ni publicó ningún cambio.** No hay reducción adicional demostrada por una nueva interpretación. La captura y las tablas constituyen la base para decidir la siguiente mejora, sin alterar la operación.

Archivos: `EVIDENCIA.json(.gz)` con hash de transmisión, `VALIDACION.json`, `INVENTARIO.md/.csv/.json`, `MODELOS.md/.json`, scripts de auditoría y análisis local. Se preservaron las evidencias del 18/11.
