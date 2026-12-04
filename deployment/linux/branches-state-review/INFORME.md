# Sucursales: causa de «Sin verificar»

Auditoría de solo lectura, **16/11/2026, aproximadamente 11:43–11:45, Paraguay**. No se modificó código funcional, Ubuntu, PostgreSQL, intervalos ni DVR. No se iniciaron consultas ISAPI. Solo se guardó evidencia local.

## Conclusión

Los DVR 01–04 **sí se verifican**. La conexión está autenticada, sus comprobaciones son recientes y el HDD informa estado normal. Sin embargo, hay canales con señal no verificable. El adaptador guarda un diagnóstico parcial (`warning`), la proyección lo convierte en `unverified` y Windows muestra «Sin verificar» sin explicar qué parte falta.

El defecto es **agrupar una comprobación parcial con la ausencia de información**, no una interrupción del programador ni una pérdida de sincronización. Tampoco corresponde sustituir ese estado por Normal solo porque no existan incidencias.

## Evidencia real

| Sucursal | Modelo | Último check general | Hora Paraguay | Señal confirmada | Canales no verificables | HDD | Incidencias |
| --- | --- | ---: | --- | --- | --- | --- | ---: |
| 01 | DS-7108HGHI-M1 | 364969 | 11:39:30 | 01, 02 | 03–08 | Normal | 0 |
| 02 | DS-7108HGHI-M1 | 364830 | 11:36:53 | 03, 07 | 01, 02, 04, 05, 06, 08 | Normal | 0 |
| 03 | DS-7104HGHI-F1 | 364843 | 11:37:00 | 02–04 | 01 | Normal | 0 |
| 04 | DS-7108HGHI-M1 | 364885 | 11:38:57 | 01–05, 07, 08 | 06 | Normal | 0 |

En los cuatro: `automatic_isapi`, `status=warning`, categoría general `normal`, `device.state=normal`, autenticación verdadera, sin error de consulta de canales. La API confirma `fresh=true`, configuración coincidente, monitoreo efectivo y `connection.state=online`. Por tanto, no son resultados antiguos, errores de autenticación ni equipos sin comunicación.

Los canales no verificables **no equivalen a cámaras sin señal**. No hay evidencia suficiente para afirmar si son canales sin uso, deshabilitados, formatos de resolución no reconocidos u otra variante del firmware. No se deben ocultar ni convertirlos en señal presente por deducción.

## Recorrido del dato

1. `backend/src/adapters/recorders/hikvision/parse.js`, `legacyChannels()`: reconoce `NO VIDEO` y una lista explícita de formatos de señal. Los demás valores quedan `unverified`. El contrato normalizado guardado no conserva el `resDesc` original ni el motivo individual.
2. `hikvision/index.js`: si algún canal está `unverified`, el resultado general es parcial, `warning`. No inventa fallas físicas.
3. `backend/src/diagnostics/service.js`: guarda ese resultado en `checks`, y actualiza el inventario a `devices.status=degraded` cuando el equipo responde pero el diagnóstico no es `ok`. En estos casos `devices.last_checked_at` coincide con el diagnóstico general señalado.
4. `backend/src/dashboard/service.js`, `observedDevice()`: para considerar Normal exige resultado `ok`, comunicación válida, todos los canales normales y HDD normal con discos verificados. Si no hay falla explícita pero tampoco cumple todos esos requisitos, devuelve `observed_state=unverified`, motivo genérico `inconclusive`.
5. La agregación de sucursal exige que todos sus equipos observados sean normales. No dispone de un estado intermedio `partial`.
6. `frontend/js/dashboard-app.js` convierte `unverified` en «Sin verificar». La tabla no explica que conexión y HDD ya fueron comprobados y que solo falta parte de la señal.

La API ya entrega este resultado; Windows no lo inventa ni está usando una copia antigua. Los hashes de los módulos de dashboard, inventario y diagnóstico detallado instalados coinciden con los analizados localmente.

### Qué significa «Última verificación»

La consulta del dashboard selecciona el último **diagnóstico general** entre `manual_isapi`, `automatic_isapi`, `automatic_tcp` y `automatic_icmp`, ordenado por inicio e ID. No toma el último check de reloj ni de grabaciones.

La fecha mostrada es `checks.finished_at` de ese diagnóstico. En la fila de una sucursal con varios equipos se usa la más reciente entre ellos. Significa **que una comprobación terminó**, no que haya sido completa ni que todos los equipos de esa sucursal estén verificados. En 01–04 hay un solo DVR por sucursal y la fuente es automática.

### Comparación con Dispositivos

`/api/inventory/dvr-overview` reutiliza la proyección de comunicación y marca el agregado `warning` como cuestión de diagnóstico. `/api/devices/:id/diagnostic-overview` separa el equipo conectado, el almacenamiento normal y cada canal; por eso el detalle contiene más información que la etiqueta de Sucursales. La vista de cámaras de Sucursales también consulta ese detalle guardado, sin iniciar diagnósticos.

El campo genérico `current_state=unverified` que algunas consultas de inventario devuelven es una precaución histórica del contrato; no debe tomarse como sustituto del diagnóstico general ni como prueba de que nunca se verificó un equipo.

## Compatibilidad ISAPI y alcance

En estos checks se consultó con éxito `/ISAPI/System/Video/inputs/channels` y `/ISAPI/ContentMgmt/Storage`. El historial de eventos HDD indica `cached_unsupported`: es una limitación independiente y no prueba daño del disco.

**No es esa consulta opcional la que impide Normal en estos casos.** Las 31 sucursales clasificadas normales tienen también eventos HDD `unsupported` o `cached_unsupported`. Las condiciones que faltan en 01–04 son los estados de señal de sus canales y, como consecuencia, el agregado `warning`.

Fotografía de la API de las 65 sucursales:

- **31 Normal**.
- **19 Sin verificar**.
- **13 Con problemas**.
- **2 Monitoreo deshabilitado/sin DVR efectivo**.

Las 19 «Sin verificar» son **01, 02, 03, 04, 08, 15, 18, 19, 27, 28, 34, 38, 39, 43, 57, 58, 61, 62 y 63**. Todas tienen HDD normal y al menos un canal no verificable en el último resultado. En 15, 34, 62 y 63 ningún canal tiene señal confirmada; aun así existe evidencia válida de comunicación y almacenamiento. No corresponde presentar esos equipos como si nunca hubiesen sido consultados.

La investigación no puede atribuir los canales desconocidos a un `resDesc` concreto: ese valor original no se conserva en los resultados examinados y no se autorizó tráfico nuevo al DVR en esta revisión. No se afirma que todos sean PAL ni que estén deshabilitados.

## Propuesta, todavía no implementada

Separar la **cobertura de la comprobación** del **estado de los componentes** y de las **incidencias confirmadas**:

| Presentación propuesta | Evidencia requerida |
| --- | --- |
| Normal confirmado | Resultado reciente/configuración coincidente; comunicación autenticada, señal de los canales aplicables y HDD realmente verificados; sin falla confirmada. No implica grabación confirmada. |
| Falla confirmada | Evidencia explícita y confirmación de las reglas existentes. Mantener visible una falla aunque otra parte sea desconocida. |
| Comprobación parcial | Hay evidencia válida reciente, pero algún componente/canal requerido no es interpretable. Mostrar qué se pudo verificar y qué falta. |
| Sin información suficiente | Sin checks, incompletos, antiguos, de otra configuración o bloqueados por autenticación/configuración. Explicar el motivo. |
| Sin comunicación | Fallo de red observado; conservar distinción pendiente de confirmación / fuera de línea confirmado. No atribuirlo a corte eléctrico o de Internet sin evidencia. |

Para 01 sería: **«Comprobación parcial · DVR en línea · HDD normal · señal confirmada 2/8; 6 canales no verificables»**, con fecha y antigüedad. Análogo para 02, 03 y 04.

Cambios propuestos:

1. Proyección backend de consulta con estado `partial`, cobertura y motivos por componente/canal; agregación coherente por sucursal, incluyendo múltiples DVR y otros equipos.
2. Actualizar contrato, filtros y presentación Windows para ese estado; reservar «Sin verificar» para falta real de evidencia utilizable. Mostrar «Último diagnóstico general» con aclaración de que puede ser parcial.
3. Conservar señal, HDD, comunicación, grabaciones y eventos separados. La incompatibilidad de una función opcional no debe borrar evidencia válida de otros componentes ni presentarse como una ausencia confirmada de eventos.
4. Si se necesita conocer el motivo original por canal, incorporar en un cambio posterior metadatos limitados y validados de `resDesc`/habilitación en las nuevas observaciones, sin XML crudo, credenciales ni reescritura de historia. Ampliar formatos solo con evidencia y pruebas. No inferir que un canal sin cámara asociada esté deshabilitado.

No basta con cambiar `warning` por Normal: también podría ocultar señal desconocida, almacenamiento no interpretable o fallas parciales. La solución propuesta debe ser una proyección de lectura; **sin cambios en el evaluador de incidencias, la doble confirmación, la recuperación ni el historial**. No se prevén migraciones para agregar el estado derivado de consulta; deberá comprobarse el contrato antes de implementarlo.

## Pruebas de regresión que debe incluir la corrección

- Fixtures de los checks reales 01–04: parcial, en línea, HDD normal y canales pendientes correctos, nunca Normal completo.
- Todos los canales y HDD normales con eventos opcionales incompatibles: Normal en el alcance general; eventos no verificables por separado.
- Señal desconocida con cero incidencias: parcial, sin generar alarma física.
- Pérdida de señal/HDD defectuoso junto a otros datos desconocidos: conservar falla y sus confirmaciones.
- Sin check, antiguo, incompleto, cambio de destino y autenticación rechazada: motivos específicos, sin falso Normal.
- Timeout de comunicación, segunda falla y recuperación: mismas reglas actuales, sin duplicados ni cierres adelantados.
- Varios DVR por sucursal, equipo más reciente y otro antiguo: fecha máxima no debe ocultar cobertura incompleta.
- Reloj/grabaciones más recientes que el general: no sustituyen su estado ni su fecha.
- Contrato API y UI: filtros/paginación de parcial, actualización cada 30 s, conservación de datos desactualizados y cero tráfico ISAPI al leer la pantalla.

## Hallazgo adicional de programación

La lectura actual muestra 01–05 nuevamente a **900 s**. El supervisor del piloto registró **reversión automática el 16/11 a las 11:36:30**, restaurando los cinco intervalos sin conflictos. Las tres muestras previas superaron el umbral conservador de p95 de 2 s: 2.217 / 2.119,4 / 2.119,4 ms, con 21–22 diagnósticos y cero timeouts, cola o leases vencidos. Se comprobó solo por lectura; no se reactivó ni ajustó el piloto.

Este hecho es independiente del problema de presentación: cambiar la frecuencia no convierte los canales desconocidos en señal confirmada. No se concluye que haya saturación del servidor a partir de ese p95 aislado; el análisis del piloto corresponde a su propia revisión.

## Evidencia

`SQL.json`: últimos diagnósticos generales normalizados de todos los DVR activos. `API.json`: páginas reales de dashboard, proyección de dispositivos, detalles de 01–04 e inventario. Captura API: `2026-11-16T14:44:06.032Z`.

Las peticiones API fueron GET autenticados, HTTPS validado, con token del servidor solo en memoria. Las vistas detalladas declaran `read_only=true`, `network_requests=0`. No se copiaron secretos ni se alteraron datos. Esta entrega es investigación y propuesta; **no se desplegó ninguna corrección**.
