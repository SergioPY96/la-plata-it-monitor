# Inventario DVR compacto — validación local del 23/11/2026

## Resultado y alcance

Se simplificó **Dispositivos → Inventario DVR** únicamente en las fuentes del cliente local. No se desplegó en Ubuntu ni se reemplazaron el ejecutable o acceso directo de producción. Se reutilizaron HTTPS y el lector independiente ya autorizado; no se emitieron nuevas autorizaciones ni se modificó DPAPI.

La pantalla muestra seis columnas: Sucursal, DVR / modelo, Estado observado, Intervalo de monitoreo, Última comprobación y Acción. Se conservó un único filtro principal de sucursal junto con Registro, Último resultado y Estado observado. Este último conserva su alcance original: **la página consultada**, indicado en su etiqueta. La paginación sigue siendo por sucursal y admite varios DVR en cada una.

## Cambios visuales y navegación

- Resumen de inventario compacto y tres contadores reales; no se inventan ceros ante ausencia de autorización o errores.
- Una sola aclaración sobre observaciones guardadas y horario de Paraguay, encima de la tabla. Se eliminaron las aclaraciones generales repetidas por fila y el pie redundante.
- El selector de equipo y la información detallada permanecen disponibles en Diagnósticos/Administración; dejan de ocupar espacio encima del listado de Inventario DVR.
- «Ver DVR» utiliza el detalle existente y cambia a Diagnósticos, conservando los filtros y la página del inventario. La fila seleccionada se identifica al regresar.
- Al refrescar se conserva el equipo elegido; seleccionar Todas las sucursales o la sucursal correspondiente tampoco lo borra. Si se elige explícitamente otra sucursal, se retira el detalle que ya no corresponde al filtro.
- El estado observado conserva la clasificación del backend. Los errores de autenticación, resultados fallidos o desconocidos no se presentan como Normal. Un resultado antiguo se identifica expresamente.
- Comunicación, HDD, cámaras, grabaciones, fecha/hora e historial siguen en el módulo individual. Consultar el resumen guardado es lectura; los botones de ejecución continúan bloqueados en Dev.
- Se mantienen la actualización automática de 30 segundos, el reintento limitado y la conservación de datos desactualizados ante errores, sin modificar el motor de monitoreo.

## Pruebas

| Validación | Resultado |
|---|---|
| Suite automatizada del cliente | **218 aprobadas, 0 fallos, 4 integraciones opcionales omitidas** |
| Regresiones nuevas de inventario compacto | Cuatro pruebas incluidas en la suite: seis columnas/filtro único; estados desconocidos; 63 DVR simulados/paginación; selección/detalle conservando filtros |
| Snapshot real de Ubuntu vía lector | **63 DVR comparados**, sin diferencias entre la clasificación original y la presentada; IDs, intervalos y acciones correspondientes verificados |
| Tauri real | Inventario autorizado y apertura del DVR correcto en Diagnósticos |
| Actualización automática real | Tras más de 30 segundos se conservaron equipo, filtro de estado, sucursal y página |
| Resoluciones 1366, 960 y 480 px | Sin desbordamiento horizontal del documento; tabla desplazable dentro de su contenedor cuando el ancho es reducido |
| Seguridad | Identidad `com.laplata.itmonitor.dev`, cuatro comandos administrativos rechazados; sin escrituras ni ejecución de diagnósticos manuales |

La comparación de los 63 DVR usa un snapshot real de `/api/inventory/dvr-overview?limit=65&offset=0`, con `read_only:true` y `network_requests:0`, renderizado en un DOM aislado. Se contrastan las filas con sus fuentes originales sin almacenar secretos. La interfaz Tauri se validó además contra la API real y se comprobó un «Ver DVR» de la segunda página, incluyendo el título y la selección correctos. La prueba simulada recorre todas las páginas y comprueba los IDs de cada acción, incluidos dispositivos históricos y sucursales pendientes.

Las cuatro omisiones son integraciones opcionales Edge/PostgreSQL preexistentes, no pruebas aprobadas. No se ejecutó una suite backend ni se actualizaron los verificadores históricos de procedencia: este cambio visual permanece local para revisión, sin aprobación de empaquetado/despliegue productivo.

## Archivos modificados

- `frontend/index.html`: estructura compacta, filtro principal único, cabecera de seis columnas y aclaración común.
- `frontend/css/visual-stage1.css`: estilos limitados al inventario, densidad y adaptación de filtros/tabla.
- `frontend/js/dvr-inventory.js`: presentación resumida, seis celdas, selección de fila y mensajes comunes.
- `frontend/js/device-views.js`: contexto visual de la pestaña seleccionada; cambiar de pestaña sigue sin ejecutar consultas.
- `frontend/js/inventory-app.js`: «Ver DVR» conserva la consulta y sincroniza selección/filtro.
- `desktop/test/dvr-inventory.test.js`: contrato actualizado de las columnas conservando las pruebas anteriores.
- `desktop/test/inventory-compact.test.js`: nuevas regresiones de presentación y navegación.

Evidencias e instrumentación local: `client-full.log`, `compact-tests.log`, `NATIVE-REVIEW.json`, `native-review.cjs` y `captures/`. Se conservaron copias de las fuentes anteriores en `rollback/`; no son instaladores ni un rollback del servidor.

## Capturas para revisión

- [Inventario, 1366 px](captures/inventory-1366.png).
- [Inventario, 960 px](captures/inventory-960.png).
- [Inventario, 480 px](captures/inventory-480.png).
- [DVR seleccionado en Diagnósticos](captures/selected-dvr.png).

La ventana Dev anterior ocupaba el puerto 1430. Se identificó por ruta y título «DEV (solo lectura)» y se cerró con `CloseMainWindow`, sin terminar la aplicación productiva. Luego se utilizó el mismo origen fijo para el ensayo Tauri.

## Revisión y reversión local

```powershell
Set-Location C:\Proyectos\la-plata-it-monitor
npm run desktop:dev
```

Para revertir únicamente esta propuesta local, cerrar Dev y recuperar las versiones correspondientes de `rollback/frontend/`. No sustituir los archivos DPAPI ni el binario instalado. Los snapshots preservan el estado local anterior a esta tarea.

El ejecutable de producción mantiene SHA-256 `BAC751AF380E9E7DBE7F9F38976C51F6C0EB4AB16633A7857DC899A5F1FFFD03`. No se realizaron acciones SSH, cambios Ubuntu/PostgreSQL, modificaciones de DVR, intervalos, diagnósticos, incidencias ni reglas de monitoreo. No se modificó el acceso directo de producción ni se realizó push.
