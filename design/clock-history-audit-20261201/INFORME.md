# Información repetitiva de fecha y hora — investigación

Fecha: 01/12/2026, Paraguay. Alcance: lectura del código y reproducciones aisladas; sin conexión nueva al servidor ni consultas a DVR. No se modificó código funcional, configuración, intervalos, incidencias, Windows ni el piloto 01/03.

## Causa identificada

El desplegable **«Historial y seguimiento de incidencias» contiene dos funciones distintas**:

1. Primero, «Fecha y hora de los DVR»: una fotografía de la última comprobación horaria de todos los DVR activos, incluidos los correctos.
2. Después, el buscador paginado de incidencias y su seguimiento histórico.

La tabla horaria no es el historial de incidencias ni una lista de todas las comprobaciones antiguas. Está ubicada bajo un encabezado que induce a interpretarla así. El renderer incluye todos los estados, sin filtro de excepciones ni paginación propia: hasta 200 DVR. Los filtros de sucursal, problema y estado situados después se aplican a las incidencias, no a esa tabla.

Esto explica una lista extensa de equipos «Dentro del umbral» al expandir el historial. Las actualizaciones de 30 segundos cambian las horas mostradas, pero no agregan filas a las anteriores.

## Flujo comprobado

| Función | Origen y consulta | Contenido real | Presentación |
|---|---|---|---|
| Estado horario por DVR | `GET /api/incidents/overview` → `clock_verifications` | DVR activos, `device_clock_monitoring`, su último check y estado de reglas; normales incluidos | `alerts-app.js` llama `updateClockViews`; aparece dentro del historial |
| Historial de incidencias | `GET /api/incidents?status=resolved...` u otros filtros | Filas de `incidents`, paginadas y filtradas | `incidents-app.js`, tabla distinta |
| Seguimiento de una incidencia | `GET /api/incidents/:id/events` | Apertura, observaciones de falla, recuperación y cambios administrativos | Detalle de la incidencia, paginado |
| Comprobaciones horarias históricas | `checks`, tipo `automatic_clock` | Lecturas normales, fallidas, no verificables e intentos omitidos, con su trazabilidad | No se enumeran íntegramente en la tabla horaria del historial |

Referencias de código:

- [index.html](../../frontend/index.html:91): el bloque `clock-monitor` está dentro de `incidents-history-browser`, antes de los filtros.
- [overview.js](../../backend/src/incidents/overview.js:47): consulta todos los DVR activos; enlaza `k.id=c.last_check_id`, ordena por sucursal y equipo, y devuelve `clock_verifications` sin excluir normales. Usa transacción `REPEATABLE READ READ ONLY` y declara `network_requests:0`.
- [clock-presentation.js](../../frontend/js/clock-presentation.js:24): almacena todas las observaciones, vacía la tabla mediante `replaceChildren()` y vuelve a dibujar hasta 200 filas, sin filtrar por gravedad.
- [alerts-app.js](../../frontend/js/alerts-app.js:34): consume el resumen y actualiza la tabla horaria. Refresco normal 30 segundos, con reintento limitado ante errores.
- [incidents-app.js](../../frontend/js/incidents-app.js:52): construye filtros exclusivamente para `/incidents`. Al expandir por primera vez el historial sin sucursal/equipo concreto, selecciona Resuelta; esto no filtra la lista horaria anterior.

## ¿Hay duplicación o incidencias normales?

La consulta obtiene el último resultado por DVR a partir de una fila de monitoreo por dispositivo y de la clave del check; no hace una unión de todas las lecturas históricas. Dos DVR distintos de una sucursal sí pueden producir dos filas legítimas. No deben deduplicarse por número de sucursal.

Reproducción aislada con 63 DVR sintéticos normales: primera renderización 63 filas; segunda renderización 63 filas; **0 filas duplicadas agregadas**. Los cuatro archivos frontend relevantes coinciden por SHA-256 con el manifiesto de producción Windows r5 del 27/11. Véase `REPRODUCCION.json`.

El código separa comprobación e incidencia:

- [service.js](../../backend/src/diagnostics/service.js:83) guarda cada resultado horario en `checks` con `check_type='automatic_clock'`. Una lectura normal recibe `status='ok'`; no es una incidencia.
- [clock-store.js](../../backend/src/diagnostics/clock-store.js:9) abre una incidencia automática solamente al alcanzar nivel crítico confirmado y dos lecturas críticas consecutivas. Una lectura normal sin incidencia previa no inserta una incidencia ni un evento de incidencia.
- Dos lecturas normales posteriores pueden recuperar una incidencia existente; ese evento y su descripción normal son historial legítimo de recuperación, no una falla nueva.
- Una incidencia todavía abierta con primera lectura normal puede mostrar recuperación pendiente. Un fallo de consulta mantiene «No verificable» y no demuestra recuperación.
- Las diferencias de zona horaria son informativas en la política vigente; no se proponen nuevas reglas.

Por tanto, la lista de relojes correctos se explica por la presentación del resumen, sin necesitar una hipótesis de incidencias falsas o duplicación de checks. **No se realizó un barrido SQL de producción en esta investigación**, de modo que no se certifica aquí la ausencia de cualquier registro anómalo individual en toda la base.

## Propuesta de simplificación, sin implementar

1. **Historial y seguimiento:** conservar únicamente incidencias y sus eventos. Mantener filtros por sucursal, DVR, tipo, estado y fechas, con paginación. Separar visualmente incidencia abierta, recuperación pendiente e incidencia resuelta.
2. **Fecha y hora en Alertas:** sustituir la lista completa por un resumen compacto: problemas confirmados, primeras lecturas anómalas pendientes de confirmación y equipos no verificables. Mostrar solo esos casos por defecto; los no verificables son advertencias de cobertura, no nuevas incidencias críticas.
3. Incluir siempre una incidencia horaria todavía abierta aunque la lectura más reciente sea normal: mostrar **«Recuperación pendiente»**, hasta que exista la segunda confirmación requerida. No ocultarla por filtrar únicamente `observed_level==='normal'`.
4. **Diagnósticos → Fecha y hora:** mantener disponible el estado individual de cualquier DVR, también los normales, con hora local, referencia Paraguay, diferencia, zona informativa y fecha de lectura. Si se necesita consultar todos los normales, ofrecer un listado voluntario y compacto de «Todos los relojes» fuera del historial de incidencias.
5. Aplicar los filtros visuales sobre una vista derivada. **Conservar el conjunto completo de `clock_verifications` en memoria:** `storedClock`, el resumen técnico y las advertencias de grabación consumen ese mismo conjunto. Filtrarlo antes de almacenarlo podría hacer desaparecer datos normales o advertencias de otros equipos.
6. Reutilizar `/incidents/overview` y las consultas existentes de incidencias; no introducir comprobaciones ISAPI, cambios de intervalos, migraciones ni eliminación de registros. Mantener filtros y selección en el refresco de 30 segundos y la renovación de sesión.
7. Si falla la consulta, conservar los últimos datos marcados como desactualizados; no convertir el fallo en «0 problemas». Diferenciar desactualización del cliente de una consulta horaria no verificable del DVR.

### Criterios previos a un eventual despliegue

- Todos normales: lista de incidencias vacía cuando realmente corresponde y resumen «Sin fallas horarias confirmadas» con cobertura conocida; los normales siguen consultables en Diagnósticos.
- Falla doblemente confirmada: visible en Alertas e historial por el ID de incidencia original.
- Primera lectura anómala: pendiente, sin inventar incidencia confirmada.
- Primera lectura de recuperación: incidencia aún visible; segunda lectura válida: pasa al historial.
- No verificable o sin conexión: nunca normal ni recuperación automática por ausencia de datos.
- No mezclar metadatos de zona horaria con error real de reloj.
- Refrescos, filtros, paginación, sesiones y desconexiones sin duplicados ni pérdida de datos; navegación sin diagnósticos adicionales.
- Mantener todos los IDs, checks y eventos existentes. Una mejora de visualización no debe cerrar, borrar ni reescribir incidencias.

## Validaciones ejecutadas

Comando: `node --test desktop/test/clock.test.js desktop/test/alerts.test.js desktop/test/incidents.test.js backend/test/clock.test.js backend/test/alerts.test.js`.

**42 aprobadas, 0 fallidas, 0 omitidas.** Pruebas unitarias y de interfaz simulada, no un ensayo nativo PostgreSQL ni Tauri real nuevo. Salida completa: `PRUEBAS.txt`.

Reproducción: `node design/clock-history-audit-20261201/reproduce.cjs`; salida `REPRODUCCION.json`, con datos sintéticos y sin tráfico de red. No se implementó ni desplegó la propuesta.
