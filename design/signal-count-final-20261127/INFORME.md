# Ajuste final de Alertas — Tauri Dev

Validado el 27/11/2026 a las 09:41:58 de Paraguay, exclusivamente en desarrollo.

- Título del listado: **Incidencias abiertas**. Se aplica en el componente exclusivo de Dev, conservando el comportamiento de producción.
- Contador de cámaras: **18 mostradas de 29 incidencias de cámaras abiertas** al filtrar pérdidas confirmadas. Pendientes: 11 de 29; ambos grupos: 29 de 29; sucursal 07 pendiente: 4 de 29.
- El numerador refleja los filtros de sucursal, estado y evidencia. El denominador conserva el total deduplicado de incidencias de cámaras abiertas; se recalculan con los nuevos datos recibidos. Los errores temporales conservan los últimos datos con su indicación de desactualización.
- La clasificación, las incidencias originales, los históricos y las reglas de recuperación permanecen intactos. No se ejecutaron diagnósticos manuales ni modificaciones del servidor.

## Validación

Suite completa del cliente: **255 pruebas, 251 aprobadas, 0 fallidas, 4 omitidas**. Las cuatro omisiones corresponden a las integraciones opcionales existentes con PostgreSQL aislado (branch-cameras, dvr-inventory, dvr-inventory-delivery y replacement). Se añadió una regresión de título, deduplicación, filtros combinados, actualización del denominador y conservación ante errores.

Tauri real, con datos guardados obtenidos mediante la autorización de lector existente: validaciones de filtros y contador satisfactorias; resoluciones 1366, 960 y 480 sin desbordamiento horizontal de la página. Evidencia en [RESULTADO.json](RESULTADO.json) y [script reproducible](validate.cjs).

Capturas: [1366](captures/alerts-1366.png), [960](captures/alerts-960.png), [480](captures/alerts-480.png).

Archivos de código modificados: `frontend/js/signal-workspace.js` y `desktop/test/signal-evidence.test.js`. Sin dependencias ni migraciones nuevas.

Tauri Dev queda abierto en Alertas, filtro de pérdidas confirmadas. Ubuntu, PostgreSQL, DVR, intervalos y producción Windows no fueron modificados. No se realizó push ni despliegue.
