# Historial visible por categoría de Alertas

Fecha: 03/12/2026. Solo desarrollo local y datos simulados.

## Resultado

«Historial y seguimiento de incidencias» sigue la categoría seleccionada en Alertas:

| Categoría | Tipos de registros |
|---|---|
| Incidencias de cámaras | Señal de cámaras |
| Fecha y horario | Reloj y zona horaria |
| HDD y grabaciones | Almacenamiento y grabación |
| DVR fuera de línea | Conectividad |
| Todas las categorías | Historial centralizado completo, incluidos registros manuales, según los filtros elegidos |

El encabezado identifica la categoría y cantidad de registros que cumplen los filtros. Se mantienen los filtros de sucursal, estado, origen y equipo. El filtro de problema ofrece los tipos compatibles y recuerda la selección por categoría; al volver a la vista conjunta se recuperan todas sus opciones.

Al cambiar de categoría, la página histórica vuelve al comienzo y se actualiza automáticamente si el historial está desplegado. Si está cerrado, se conserva la nueva selección y se consulta al abrirlo o en la actualización periódica existente. Las respuestas tardías de la categoría anterior no se publican. El detalle de otra categoría se oculta; una navegación explícita a una incidencia puede seleccionar su categoría para conservar el acceso al detalle y sus eventos.

No se crean historiales separados. Los cambios de estado, aperturas y recuperaciones se consultan desde los mismos registros y endpoints de eventos. No se duplicó ni eliminó información, y no se cambió la clasificación de incidencias.

## Consultas existentes y paginación

La API actual permite un solo `type` por GET. Para cámaras y conectividad se usa directamente ese filtro. Para fecha/horario y HDD/grabaciones se leen dos flujos tipados y se combinan con los criterios de orden existentes, a la precisión temporal que entrega la API. Se mantienen el contador conjunto y la paginación global de 50 filas, sin filtrar únicamente una página incompleta de datos generales.

La combinación mantiene dos buffers de hasta cien filas y la página de salida, no todo el historial en RAM. La prueba recorre 240 registros intercalados y verifica todos sus IDs, sin omisiones ni duplicaciones. Si el volumen o un cambio concurrente impide validar la lectura, se informa el error en vez de presentar un resultado truncado como completo. La lectura combinada conserva un presupuesto de seguridad de veinte segundos; para páginas muy profundas puede ser necesario acotar sucursal, estado o problema. Los registros permanecen en el servidor.

Solo se utilizan GET de datos almacenados; no se ejecutan diagnósticos ni consultas ISAPI. No se requieren cambios de backend, SQL, migraciones, permisos o reglas de monitoreo.

## Archivos

- `frontend/js/category-history.js`: asociación categoría/tipos y unión paginada de lecturas.
- `frontend/js/incidents-app.js`: actualización de alcance, conservación de filtros, tratamiento de respuestas tardías y detalle de eventos.
- `desktop/test/category-history.test.js`: cinco pruebas de filtros, paginación, orden y contratos incompletos/cancelados.
- `desktop/test/category-history-ui.test.js`: cuatro pruebas de categorías, recuperaciones, filtros, concurrencia y navegación explícita.
- Revisión de procedencia local y hash actualizados sin autorización productiva; revisión previa conservada en esta carpeta.

La integración es opcional y se activa con el modo de presentación del laboratorio. El comportamiento por defecto del cliente anterior se conserva; no se modificó el ejecutable instalado.

## Validaciones

| Prueba | Resultado |
|---|---|
| Backend completo | 541 aprobadas, 0 fallidas, 42 integraciones opcionales omitidas |
| Cliente completo | 299 aprobadas, 0 fallidas, 4 integraciones opcionales omitidas |
| Nuevas pruebas | 9 incluidas en las 299 |
| Historia por categoría | Incidencias abiertas y resueltas; reloj/zona; HDD/grabaciones; cámaras y conectividad |
| Eventos | Aperturas y recuperaciones accesibles en los registros simulados; sin escrituras |
| Concurrencia | Respuesta anterior ignorada; recarga automática de la última categoría elegida |
| Filtros | Sucursal, estado y origen conservados; problema restaurado por categoría |
| Tauri real | Cambio por categoría, mismos registros originales en vista conjunta, detalle accesible y ocultación de detalle ajeno |
| Resoluciones | 1366, 960 y 480 px, sin desbordamiento horizontal |

Las omisiones no se cuentan como aprobaciones. El laboratorio abierto contiene tres incidencias históricas de cámaras y ninguna de los otros tipos. Los casos positivos de recuperaciones y de categorías con varios tipos se verificaron con fixtures aislados, sin insertar datos nuevos en ese laboratorio ni en producción.

## Capturas

- Historial de cámaras: [1366 px](captures/history-signal-1366.png), [960 px](captures/history-signal-960.png), [480 px](captures/history-signal-480.png).
- Historial horario: [1366 px](captures/history-time-1366.png), [960 px](captures/history-time-960.png), [480 px](captures/history-time-480.png).

Tauri Dev quedó abierto en **Alertas → Incidencias de cámaras**, con el historial desplegado. Comando habitual: `npm run desktop:dev`.

Producción Windows, Ubuntu, PostgreSQL operativo, autorizaciones reales, monitoreo, intervalos y DVR permanecen intactos. No se realizó despliegue ni push.
