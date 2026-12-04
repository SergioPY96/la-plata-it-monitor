# Alertas — revisión visual local, 24/11/2026

## Resultado

Se implementó el rediseño únicamente en las fuentes locales, partiendo del cliente productivo `6.5.42-visual-20261124-r3`. **Tauri Dev quedó abierto en Alertas**, con identidad `com.laplata.itmonitor.dev`, lector independiente y el indicador DESARROLLO · SOLO LECTURA. No se compiló ni publicó un nuevo cliente de producción.

La revisión final terminó a las 17:01:47, horario de Paraguay. El ejecutable productivo y su acceso directo conservan los hashes registrados al inicio: [antes](PRODUCTION-BEFORE.json), [después](PRODUCTION-AFTER.json). El ejecutable sigue teniendo SHA-256 `31fd718012421c64828daaeb910b381ff363b96c2453dbe683e23fe3e6820ccc`.

## Presentación y navegación

- Se conservan las cuatro categorías, con número de incidencias automáticas activas confirmadas y sucursales distintas afectadas. No se generan incidencias a partir de estados parciales, resolución configurada ni resultados desconocidos.
- Las tarjetas filtran una única tabla compacta de siete columnas: sucursal, equipo, categoría, canal, apertura en Paraguay, estado y «Ver detalle». Se priorizan las incidencias según la prioridad ya registrada. La selección de categoría, sucursal y estado se aplica localmente sobre los resultados que Alertas ya consulta.
- «Ver detalle» selecciona el equipo en Dispositivos → Diagnósticos, abre el apartado relacionado e identifica el canal en una banda de contexto y en su fila técnica. «Volver a Alertas» conserva los filtros y recupera la posición de navegación. No pulsa «Verificar ahora» ni ejecuta diagnósticos.
- El historial existente permanece separado y cerrado inicialmente, con sus filtros, detalle, seguimiento, fechas de apertura/recuperación y paginación. Su primera apertura general selecciona Resueltas; las navegaciones explícitas y el seguimiento existente conservan su comportamiento. No se duplicó el historial en otro módulo.
- Se mantienen la actualización de 30 segundos y los reintentos limitados existentes. Los resultados previos permanecen visibles ante una falla temporal, marcados como desactualizados. Sin autorización o sin consulta confirmada se muestran guiones/mensajes de restricción, no ceros inventados.
- Se preservan filtros, selección y foco al actualizar; las actualizaciones de una fila restauran su foco sin desplazar la página. Los controles tienen etiquetas y foco visible. En anchos pequeños la tabla permite desplazamiento horizontal dentro de su contenedor, sin desbordar la página.

## Datos reales contrastados

La revisión comparó las tarjetas con las incidencias devueltas por los GET existentes de Ubuntu. En la captura final:

| Categoría | Incidencias activas | Sucursales afectadas |
|---|---:|---:|
| Fecha y horario | 0 | 0 |
| Cámaras sin señal | 31 | 13 |
| HDD y grabaciones | 0 | 0 |
| DVR fuera de línea | 2 | 2 |
| Total de incidencias | 33 | No se suman sucursales entre categorías |

Los ceros anteriores proceden de una consulta real satisfactoria. Las cifras pueden variar por el monitoreo normal del servidor; no se congelaron ni alteraron los datos. Se consultó una página real de **50 incidencias resueltas** mediante el historial existente.

El recorrido validado abrió el DVR de **sucursal 06, dispositivo 27, canal 04**, con identificación del canal y filtros conservados al regresar. No se modificó el equipo.

## Validaciones

| Prueba | Resultado |
|---|---|
| Suite completa del cliente | **242 aprobadas, 0 fallidas, 4 omitidas**, 246 casos |
| Tauri Dev con datos reales HTTPS | Aprobado |
| Contadores y sucursales por categoría frente a API | Coincidentes |
| Recorrido Alertas → DVR/canal → Alertas | Aprobado |
| Desconexión simulada únicamente en el cliente | Conserva datos, muestra desactualización y recupera la consulta |
| Actualización de 30 segundos | Observada; filtros, foco y desplazamiento conservados |
| Sesión corta del lector | Lectura satisfactoria después del plazo nativo de 240 segundos; observación de 354 segundos sobre el mismo proceso Dev |
| Aislamiento administrativo nativo | `admin_restore`, `admin_status`, `admin_enroll` y `admin_revoke` rechazados con `DEVELOPMENT_READ_ONLY` |
| Rutas nativas fuera del alcance lector | Tres rechazadas con `READ_ONLY_FORBIDDEN`, antes de escrituras o diagnósticos |
| POST desde el cliente Dev | Bloqueado con `development_read_only`, sin ejecutar escritura real |
| Resoluciones 1366 / 960 / 480 | Capturadas y sin desbordamiento horizontal de página |
| Historial resuelto | Consultado, separado de las incidencias activas |
| Producción | Ejecutable y acceso directo sin cambios |

Las cuatro pruebas opcionales omitidas requieren las integraciones PostgreSQL aisladas habilitadas mediante `TEST_REPLACEMENT_E2E`; no se cuentan como aprobadas. No se utilizó PostgreSQL de producción para ejecutarlas. No hubo modificaciones nativas en esta etapa: se validaron los bloqueos del binario Dev real y la suite del cliente.

Las cinco pruebas nuevas cubren tabla/fechas, separación de estados resueltos y desconocidos, filtros y falta de autorización, navegación y renovación de contexto, escape de texto, foco de fila y retirada visual de incidencias recuperadas sin modificar sus registros.

Evidencias: [suite del cliente](client-full.log), [revisión Tauri](NATIVE-REVIEW.json), [estado final abierto](REVIEW-OPEN.json), [hashes de fuentes](SHA256.json).

## Consultas y seguridad

El nuevo módulo de tabla **no recibe una función de acceso a red**. Reutiliza la lista completa y paginada de incidencias activas que ya obtenía `readActiveIncidents`. Cambiar sus filtros no agrega consultas al servidor ni a los DVR. El recorrido al detalle utiliza los GET existentes de inventario, canales y `diagnostic-overview`, todos sobre datos almacenados. Las rutas observadas constan en `NATIVE-REVIEW.json` y no incluyen ejecución de diagnósticos ni búsquedas de grabaciones.

La sesión del lector puede renovarse por su mecanismo técnico existente; no se otorgan permisos administrativos ni se realizan escrituras de negocio. Las pruebas de denegación no enviaron escrituras de prueba a producción. No se copiaron, descifraron ni eliminaron credenciales DPAPI.

La desconexión y la observación de consultas se instrumentaron temporalmente sobre el módulo servido al WebView de prueba, sin modificar su archivo ni el servidor Ubuntu. La revisión final recargó las fuentes oficiales sin esa instrumentación, volvió a contrastar los contadores y comprobó foco y desplazamiento durante otra actualización de 30 segundos. Los fallos de instrumentación anteriores se conservan en los registros; el resultado vigente es `NATIVE-REVIEW.json` más `REVIEW-OPEN.json`.

Durante el ensayo se corrigieron dos problemas del verificador —importación de rutas Windows y dependencia del servidor Dev respecto del proceso de ensayo— y se repitió la revisión tras una recarga automática de desarrollo. La suite también detectó que cambiar indiscriminadamente el filtro inicial a Resueltas rompía el seguimiento previo; se conservó ese flujo y se limitó el cambio a la primera apertura general del historial. La suite completa final está aprobada.

## Archivos

| Archivo | Cambio |
|---|---|
| `frontend/index.html` | Tabla y filtros de incidencias activas; contexto y regreso desde Diagnósticos |
| `frontend/css/visual-stage1.css` | Diseño compacto, adaptación, foco, selección y estados desactualizados |
| `frontend/js/alert-workspace.js` | Presentación y filtrado local; sin acceso a red |
| `frontend/js/incident-cards.js` | Modo compacto opcional y selección de categoría; clasificación existente conservada |
| `frontend/js/incidents-app.js` | Reutilización de registros, continuidad de filtros, historial y regreso |
| `frontend/js/inventory-app.js` | Navegación al DVR/canal sin ejecutar diagnósticos |
| `desktop/test/alerts-visual.test.js` | Cinco regresiones nuevas |
| `design/alerts-visual-20261124/` | Respaldo de fuentes anteriores, ensayos, capturas, hashes e informe |

## Capturas y revisión

- [Alertas, 1366 píxeles](captures/alerts-1366.png).
- [Alertas, 960 píxeles](captures/alerts-960.png).
- [Alertas, 480 píxeles](captures/alerts-480.png).
- [DVR/canal seleccionado desde una incidencia](captures/diagnostic-context.png).
- [Datos conservados durante desconexión simulada](captures/disconnection.png).
- [Historial resuelto](captures/history.png).

Tauri Dev queda abierto en Alertas. Para abrirlo posteriormente, cerrar previamente otra ejecución Dev que ocupe el puerto 1430 y ejecutar:

```powershell
Set-Location C:\Proyectos\la-plata-it-monitor
npm run desktop:dev
```

Las fuentes anteriores están en `rollback/frontend/`. Para descartar únicamente esta propuesta local, cerrar Dev, recuperar esos seis archivos frontend y retirar del conjunto de fuentes el módulo nuevo y su prueba, conservando esta evidencia. No es necesario tocar la aplicación instalada ni las autorizaciones.

**No se modificaron Ubuntu, PostgreSQL, DVR, intervalos, reglas, diagnósticos ni históricos. No se realizaron migraciones, push ni despliegue productivo. La publicación queda pendiente de aprobación del usuario.**
