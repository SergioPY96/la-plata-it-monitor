# Panel general compacto — revisión local

20/11/2026. **Implementado y validado en Tauri real; no aplicado al acceso directo de producción.**

## Cambios

- Eliminado «Explorar estados por sucursal →» y su controlador. La pestaña superior Sucursales conserva su navegación y funciones.
- Cobertura del inventario compacta: equipos registrados, DVR registrados y equipos habilitados en una fila adaptable. Sucursales y DVR monitoreados quedan como contexto secundario, sin perder sus indicadores.
- Fecha de consulta junto al encabezado del bloque; se conserva la indicación de datos desactualizados. La habilitación sigue diferenciada del estado observado.
- Cinco indicadores principales: incidencias activas, sucursales afectadas, cámaras sin señal, HDD y DVR fuera de línea. El contador de conexión se trasladó desde el detalle de verificaciones sin duplicar su ID ni cambiar su origen.
- Se mantienen las incidencias, grabaciones/verificaciones, detalles técnicos, navegación, filtros y actualización existentes. No se modificaron los módulos de consulta de alertas ni los clasificadores de resultados.

Archivos de interfaz modificados: `frontend/index.html`, `frontend/css/visual-stage1.css` y `frontend/js/dashboard-app.js` (únicamente eliminación del controlador del enlace). Pruebas: contrato visual actualizado en `desktop/test/compact-dashboard.test.js` y nuevas regresiones en `desktop/test/panel-compact.test.js`.

## Resultados

| Comprobación | Resultado |
|---|---|
| Suite de escritorio | **197 aprobadas, 0 fallidas, 4 integraciones opcionales omitidas**, 201 totales. |
| Navegación redundante | Enlace y controlador eliminados; pestaña Sucursales conservada. |
| Integridad del HTML | IDs únicos, todos los contadores existentes conservados y un solo contador de conectividad. |
| Tauri nativo | Candidato release optimizado, política de desarrollo deshabilitada y exclusión del panel global experimental conservada. |
| Datos reales guardados | API HTTPS existente, autorización nativa DPAPI; sin diagnósticos ni escrituras de inventario. |
| Resoluciones | 1366, 960 y 480 px; sin desbordamiento horizontal global en Panel ni Sucursales. |
| Altura de cobertura | 101,5 px a 1366 y 960; 168,1 px a 480. |
| Actualización | Ciclo real de 30 segundos; selección y filtros conservados. |
| Renovación | Recuperación real de sesión tras un 401 simulado en el cliente, sin perder cámaras ni selección. |
| Desconexión | Fallo temporal simulado en el cliente; datos retenidos como desactualizados y recuperación satisfactoria. |
| Contadores | Resumen y cuatro categorías comparados con respuestas API: coincidencia comprobada. Véase `DEPLOYMENT-NATIVE-RESULTS.json`. |
| Producción | Acceso directo y ejecutable actualmente instalado verificados por SHA-256: **sin cambios**. |

Las cuatro omisiones son las mismas integraciones optativas con PostgreSQL aislado de la etapa anterior; no se habilitaron ni utilizaron bases operativas. El candidato se ejecutó con un perfil WebView2 temporal independiente y se cerró al finalizar. No se alteró la ventana operativa existente.

## Capturas del Panel

- [1366 px](captures/panel-1366.png).
- [960 px](captures/panel-960.png).
- [480 px](captures/panel-480.png).

Son capturas de Tauri real con información interna guardada del servidor; no son una maqueta ni video en vivo. Las cifras corresponden al momento de lectura y pueden evolucionar por el monitoreo existente.

## Candidato y reversión

El ejecutable local de revisión es `preview/LaPlataITMonitor-panel-compact-r1.exe`, compilación **6.5.42-panel-compact-preview-r1** (versión base Tauri 0.1.0). No se publicó un instalador ni se reemplazó el ejecutable `artifacts/LaPlataITMonitor-visual-stage1-r1.exe` utilizado por el acceso directo.

Se preservaron las fuentes anteriores en `before/` y sus hashes en `BEFORE-SHA256.json`. Para descartar esta revisión basta restaurar los tres archivos de interfaz desde esa copia, conservando cualquier cambio posterior. La aplicación instalada no necesita reversión porque no se actualizó.

Los archivos `BEFORE-WINDOWS.json` y `VALIDACION-FINAL.json` documentan que el enlace y el ejecutable operativo no cambiaron. No se utilizó SSH ni se modificó Ubuntu, PostgreSQL, DVR, intervalos, diagnósticos, incidencias o historial. No se realizó push.

La actualización del acceso directo queda pendiente de la revisión de estas capturas.
