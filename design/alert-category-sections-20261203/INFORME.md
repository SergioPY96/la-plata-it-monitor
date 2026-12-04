# Alertas: información por categoría

Cambio de presentación local del 03/12/2026.

La tabla `clock-attention` era un bloque independiente de la categoría del listado de incidencias. Por ello permanecía visible al seleccionar cámaras, almacenamiento o conectividad.

Se sincronizó la visibilidad de los bloques auxiliares con la categoría seleccionada, exclusivamente en el perfil nuevo de desarrollo:

| Selección | Información visible |
|---|---|
| Incidencias de cámaras | Incidencias y evidencia de cámaras; filtro de evidencia; sin tabla horaria |
| Fecha y horario | Incidencias horarias y comprobaciones que requieren atención; sin indicadores/filtro de cámaras |
| HDD y grabaciones | Incidencias de almacenamiento y grabación; sin bloques horarios o de cámaras |
| DVR fuera de línea | Incidencias de conectividad; sin bloques horarios o de cámaras |
| Todas las categorías | Vista conjunta, incluyendo comprobaciones horarias y evidencia de cámaras |

El historial común permanece disponible y conserva sus filtros. Ocultar un bloque no borra sus filas, resultados ni selección. Las actualizaciones respetan la categoría. No se modifican la clasificación de incidencias ni sus reglas de detección/recuperación.

## Cambios

- `frontend/js/signal-workspace.js`: visibilidad sincronizada de la tabla horaria y del filtro de evidencia; solo con `presentationClarity` del laboratorio.
- `desktop/test/alert-category-sections.test.js`: tres regresiones de selección, conservación de datos/filtros e invariancia del modo anterior.
- Revisión local de procedencia y su hash actualizados, sin aprobación productiva; revisión anterior conservada en esta carpeta.

## Validación

- Suite completa del cliente: **290 aprobadas, 0 fallidas y 4 integraciones opcionales omitidas**. Las tres pruebas nuevas están incluidas en ese total.
- Tauri real: 12 combinaciones de categoría/resolución aprobadas; 1366, 960 y 480 px.
- Comprobado: selección por tarjeta y desplegable, actualización conservando categoría, recuperación de vista conjunta, conservación de filas y filtro de sucursal horario.
- Mismos IDs de incidencias, URL y estado de sesión durante la navegación; sin errores JavaScript y sin desbordamiento horizontal de página.
- No se repitieron suites backend o pruebas nativas porque no se modificaron esos componentes. Procedencia local verificada.

## Capturas

- Cámaras: [1366 px](captures/signal-1366.png), [960 px](captures/signal-960.png), [480 px](captures/signal-480.png).
- Fecha y horario: [1366 px](captures/time-1366.png), [960 px](captures/time-960.png), [480 px](captures/time-480.png).

Tauri Dev quedó abierto en **Alertas → Incidencias de cámaras**, con la tabla horaria oculta. Puede revisarse con `npm run desktop:dev`.

Ubuntu, producción Windows, PostgreSQL operativo, autorizaciones reales, monitoreo, intervalos e incidencias sin cambios. No se ejecutaron diagnósticos manuales, consultas ISAPI ni push. No se realizó despliegue.
