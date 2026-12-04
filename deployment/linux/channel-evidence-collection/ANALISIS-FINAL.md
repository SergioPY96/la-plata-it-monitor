# Análisis final de evidencia ISAPI de canales

20/11/2026. Auditoría de solo lectura, sin consultas a los DVR, cambios de intervalos ni despliegue del parser.

## Resultado

El recolector finalizó y está deshabilitado. Se conservaron **87 registros de 62 de los 63 DVR**, sin descartes ni fallos de sondeo al cierre. La evidencia identifica **10 de los 69 canales desconocidos originales como candidatos: 6 PAL y 4 Lite**. No se confirmó ni reclasificó automáticamente ninguno. Para los otros 59 no hay evidencia suficiente en esta exportación.

En cinco DVR, la respuesta utiliza una envoltura `ChanStatusList` con contenedores `ChanStatus`, mientras `modernChannels()` exige el arreglo `data.ChanStatus` directamente en la raíz. Esto provoca `invalid_response` antes de interpretar los flags. La mejora propuesta consiste en normalizar esa envoltura de manera restringida, no en reconocer PAL o Lite como prueba de señal.

## Cierre y conservación de evidencia

| Comprobación | Evidencia |
| --- | --- |
| Ventana autorizada | 19/11/2026 15:27:46 → 22:27:46, Paraguay |
| Cierre confirmado | 19/11/2026 22:28:03, Paraguay; 20/11 01:28:03 UTC |
| Unidad temporal | Inactiva; `Result=success`, salida 0 |
| API administrativa, comprobada nuevamente el 20/11 | `capture_enabled=false`, `ephemeral=true`, `network_requests=0` |
| Configuración | Recibo `CAPTURE-FINAL.json`: `environmentRestored=true` |
| Backend / guardián periódico | Activos; HTTPS verificado y programador activo |
| Exportación | 87 registros, 62 equipos, 0 descartes, 0 fallos de sondeo al cierre |
| Descarga | SHA-256 del flujo comprimido verificado antes de generar el informe local |

El supervisor exportó las muestras anonimizadas antes del reinicio que restauró la configuración y eliminó el búfer RAM del backend. Conservó su propia copia en RAM y el archivo de exportación. El recibo y el Markdown final se escribieron **después** de comprobar desactivación y salud, a las 01:28:03 UTC. La exportación precedió al vaciado del búfer; no se afirma que el Markdown final precediera a ese vaciado. No se perdió la evidencia exportada.

La transferencia automática prevista en Windows no produjo el archivo local final. En esta auditoría se descargó nuevamente la exportación conservada en Ubuntu y se verificó su integridad, sin reactivar el recolector. No se borraron exportaciones ni secretos del servidor.

## Calidad de las respuestas

| Respuesta | Registros | DVR distintos | Interpretación permitida |
| --- | ---: | ---: | --- |
| HTTP 200 JSON, `ChanStatusList`, muestras de canal interpretables | 10 | 5 | Flags contrastables por canal; rechazo de envoltura confirmado |
| HTTP 200 JSON, `ChanStatusList`, sin campos de canal recuperables | 14 | 9 | La raíz no demuestra señal, respuesta vacía ni inventario completo |
| HTTP 200 JSON, raíz fuera de la lista permitida | 21 | 17 | El saneamiento omite nombres/campos desconocidos; no permite concluir incompatibilidad ni ausencia de cámaras |
| HTTP 404 HTML, categoría operativa `unsupported` | 42 | 31 | Endpoint no compatible. El recolector etiqueta técnicamente `malformed` al intentar resumir HTML; no implica daño ni cámaras defectuosas |
| **Total** | **87** | **62** | Un DVR no produjo evidencia moderna durante la ventana |

Las diez muestras interpretables cubren 28 canales únicos de cinco DVR, observados en dos reevaluaciones por equipo separadas aproximadamente seis horas. No se adelantó el vencimiento de caché. No hubo muestras con raíz directa `ChanStatus` aceptada por el parser actual.

No se conservaron cuerpos completos, campos no permitidos ni el árbol íntegro de anidamiento. La evidencia conserva raíz, contenedor, tipos, muestras e IDs; una corrección futura deberá validar expresamente el anidamiento completo aceptado. `other` y `samples=[]` no equivalen a respuesta vacía o canal libre.

## Campos: señal, configuración y grabación

| Campo | Datos encontrados | Uso y límite |
| --- | --- | --- |
| `chanNo` | Números 1–4 o 1–8; ningún caso desde cero entre las muestras interpretables | Asociación por canal, con integridad y ausencia de duplicados |
| `online` | Número `1` | Estado reportado; insuficiente por sí solo para confirmar video |
| `signal` | Números `0` y `1` | En los canales contrastados, `0` coincide con señal legacy confirmada y `1` con `NO VIDEO`; no invertir por intuición del nombre |
| `record` | Números `0` y `1` | Flag observado; no sustituye la búsqueda de segmentos ni confirma grabación histórica o falla por movimiento |
| `enable` | Número `1` cuando existe; ausente en la muestra del último canal de cada DVR | Habilitación, separada de señal. Ausente no significa deshabilitado; habilitado no confirma cámara conectada |
| `resDesc` legacy | PAL, Lite, HD720P y NO VIDEO | PAL/Lite siguen siendo ambiguos. Los estados ya validados mantienen sus reglas actuales |

Hay canales con señal moderna reportada y `record=0`: canal 04 del DS-7108HGHI-M1/V4.83.610 y canal 03 del DS-7104HGHI-M1/T/V4.83.614. Señal y grabación deben permanecer independientes.

## Comparación por modelo, firmware y canal

| Perfil | Muestras / DVR | Canales | Resultado |
| --- | --- | --- | --- |
| DS-7108HGHI-M1 / V4.83.610 | 2 / 1 | 01–02 conocidos; **03–08 PAL desconocidos** | Numeración completa, `online=1, signal=0`. Los canales 01–02 concuerdan en ambas lecturas. **6 candidatos PAL**, sin reclasificar |
| DS-7104HGHI-M1/T / V4.83.614 | 2 / 1 | **01–04 Lite desconocidos** | Numeración completa, `online=1, signal=0`. No hay referencias independientes de señal/pérdida en el mismo perfil. **4 candidatos condicionados a validación adicional** |
| DS-7104HGHI-M1/T / V4.83.600 | 4 / 2 | 01–04 de ambos equipos | 16 comparaciones coincidentes, incluyendo señal y pérdida. Útil para regresión; no aporta desconocidos originales |
| Modelo anonimizado `other` / V4.83.613 | 2 / 1 | 02, 04, 07 y 08 sin señal; restantes con señal | 16 comparaciones coincidentes, incluyendo ocho observaciones de pérdida. No habilitar un perfil genérico `other` |
| M1 V4.71.400, V4.71.411, V4.75.011 y V4.75.000 | 14 / 9 | Incluyen PAL/Lite | Raíz conocida, sin muestras suficientes de flags; no contarlos como solucionables |
| K1 y F1 con otras raíces o HTTP 404 | 63 / 48 | Incluyen PAL/Lite | Evidencia moderna insuficiente; conservar No verificable |

Total: **36 comparaciones sobre estados conocidos, 0 contradicciones**, sobre 18 canales únicos (13 con señal y 5 sin señal), repetidos en dos lecturas. No son 36 cámaras distintas ni prueban una recuperación en el mismo canal. V4.83.614 requiere especial cautela porque no aporta referencias conocidas propias.

Los diez candidatos coinciden de forma única con el inventario original por modelo, firmware, número de canal y resolución: sucursal 01, canales 03–08; sucursal 63, canales 01–04. La exportación conserva únicamente seudónimos; esta correspondencia utiliza el inventario previo guardado, no consultas a DVR.

`CANALES-EVIDENCIA.csv` detalla los 300 canales emparejados de 62 DVR: modelo, firmware, canal, instante, estado legacy, resolución, flags modernos disponibles y condición de candidato. Son los últimos emparejamientos por equipo durante siete horas, no un corte simultáneo de los 304 canales.

## Alcance potencial sobre los 69 originales

| Grupo original | Candidatos con flags modernos | Sin evidencia suficiente para esta mejora |
| --- | ---: | ---: |
| 51 PAL | 6 | 45 |
| 18 Lite | 4, condicionados a validar el perfil | 14 |
| **69** | **10 potenciales (14,5%)** | **59** |

**Canales efectivamente reclasificados: cero.** Si un perfil no supera las validaciones, debe conservar No verificable. Estos números no autorizan a presentar los diez como señal certificada.

La cohorte original no es un contador congelado: la operación normal cambia señales y disponibilidad. La consulta SQL de solo lectura del 20/11, conservada en `CIERRE-VERIFICADO.json`, encontró 217 con señal, 19 sin señal y 68 no verificables entre los últimos diagnósticos de 63 DVR. Esa variación no fue causada por un parser nuevo. Los 64 desconocidos presentes en los emparejamientos de la captura tampoco sustituyen a una instantánea SQL.

## Conservación de pérdidas e incidencias

Los hashes de `parse.js` y `incidents/evaluate.js` siguen idénticos a la versión anterior. Las 21 incidencias que respaldaban las pérdidas originales permanecen en PostgreSQL: 17 abiertas y cuatro resueltas automáticamente. No se borró ninguna.

Las cuatro recuperaciones pertenecen a los canales 01–04 de sucursal 10 (incidencias 109–112). Se conservan `recovery_pending` a las 15:59:14 y `recovered` a las 16:14:15 de Paraguay del 19/11, con checks automáticos 593955 y 594725 y `signal_present` en ambos. Se respetaron doble confirmación e historial. No sería correcto forzar esas 21 incidencias como abiertas cuando hubo recuperación real.

No se encontraron claves de incidencias activas de señal duplicadas. No se ejecutaron actualizaciones SQL ni cierres administrativos.

## Propuesta siguiente, sin implementación

1. Diseñar en pruebas una normalización estricta de `ChanStatusList` con una única lista `ChanStatus`, preservando el contrato directo actual. Rechazar listas ambiguas, duplicadas, incompletas o sin IDs válidos; no buscar objetos arbitrarios recursivamente.
2. Mantener los flags numéricos y la semántica existente; separar habilitación, señal y grabación. No ampliar la lista de resoluciones que confirman señal con PAL/Lite.
3. Validar por modelo/firmware: pérdida explícita, señal conocida, campos ausentes, canal deshabilitado, desconexión y recuperación. Priorizar los seis PAL con contraste parcial del mismo equipo; mantener condicionados los cuatro Lite.
4. Reproducir la cohorte original y las 21 pérdidas conocidas sin escrituras operativas. Exigir cero pérdida de alertas verdaderas, cero cierres por desconocimiento y cero nuevas solicitudes.
5. Para los otros 59, estudiar primero si las estructuras ya recibidas pueden describirse mediante una lista permitida más precisa del recolector. Requeriría otra mejora revisada y nueva captura autorizada, sin aumentar llamadas ISAPI. No ampliar indiscriminadamente el registro de cuerpos.
6. Solo si eso no basta, proponer una lectura agregada alternativa por DVR con evidencia de compatibilidad, costo y autorización. Esta captura no demuestra una ruta adicional fiable para esos modelos ni autoriza ejecutarla. Evitar consultas individuales por canal como primera opción.

La normalización propuesta tendría **cero solicitudes ISAPI adicionales**, consumiendo la misma respuesta moderna y respetando la caché. No se propone desplegar todavía, cambiar intervalos, ampliar perfiles automáticamente ni alterar confirmación/recuperación.

## Archivos y comprobaciones reproducibles

- `FINAL-ANONYMIZED.json` y `final-transfer.log`: exportación y SHA-256 verificados.
- `CIERRE-VERIFICADO.json`: SQL de solo lectura, incidencias, hashes y estado de unidades.
- `ANALISIS.json`: grupos y diez candidatos reproducibles.
- `CANALES-EVIDENCIA.csv`: comparación por equipo seudonimizado y canal.
- `INFORME-FINAL.md`: resumen automático, complementado por las limitaciones de este documento.
- `auditar-captura.cjs`: análisis offline, sin cliente de red ni escrituras operativas.

```powershell
node deployment/linux/channel-evidence-collection/auditar-captura.cjs
node --test deployment/linux/channel-evidence-collection/control.test.cjs
```

Se comprobaron límites, cierre, diez coincidencias únicas con el inventario original y agrupación sin duplicar lecturas. Las ocho pruebas de control, integridad y análisis aprobaron. No se compiló Tauri, ejecutaron migraciones ni actualizaron Ubuntu o Windows para esta auditoría.
