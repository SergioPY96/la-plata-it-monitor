# Dispositivos — tres pestañas internas, desarrollo local

23/11/2026. Implementado y validado localmente; **no desplegado**.

## Organización

- **Inventario DVR:** resumen existente de registrados, habilitados y sucursales pendientes; tabla DVR por sucursal con intervalos, comunicación, resultado y última comprobación. Conserva filtros por sucursal, registro y último resultado. Se agregó un filtro local de estado observado, explícitamente limitado a la página consultada, para no incorporar otra consulta ni modificar la API. La selección de otros tipos de dispositivos y equipos históricos sigue disponible en un bloque plegable.
- **Diagnósticos:** identificación, comunicación, cámaras, HDD, fecha/hora y grabaciones del equipo seleccionado, organizados en bloques desplegables. Los resultados y etiquetas existentes no se recalculan. Fecha/hora se mantiene en el estado técnico guardado disponible bajo autorización; no se añadió otra consulta. Se conserva la separación entre señal y grabación, las fechas y el historial. Las acciones manuales continúan requiriendo autorización y clic explícito.
- **Administración:** autorización administrativa, registro, detección, reemplazo, credenciales, monitoreo individual/global, grabaciones automáticas y asociaciones de canales. Se trasladaron los controles originales, sin clonarlos ni cambiar sus endpoints o validaciones.

Solo se muestra un panel interno. Un selector común conserva el equipo seleccionado entre pestañas; seleccionar otro equipo consulta su inventario y canales almacenados mediante las rutas ya existentes, sin ejecutar ISAPI. Los accesos «Ver DVR» del resumen abren Diagnósticos; «Agregar DVR» abre Administración mediante la detección existente, respetando permisos.

Cambiar de pestaña no llama al backend ni inicia diagnósticos. Se mantiene el refresco de datos guardados que ya tenía el inventario. La pestaña, los filtros y el equipo permanecen al actualizar o volver de otra sección. Una falla temporal conserva el listado y detalle anteriores, señalados como desactualizados; rechazo de autorización o cambio de servidor mantiene la limpieza de datos correspondiente.

## Permisos y limitación visible en Dev

El perfil real sigue siendo `com.laplata.itmonitor.dev`, origen `http://127.0.0.1:1430`, con el indicador **DESARROLLO · SOLO LECTURA**. No recupera autorización administrativa ni archivos DPAPI de producción; no envía Authorization en lecturas.

Los contadores DVR y los resultados técnicos protegidos requieren autorización según el backend actual. En Dev se muestran **Información restringida** y guiones, nunca ceros ni estados normales inventados. No se amplió ese permiso para obtener capturas. Las imágenes reales muestran esta restricción. El listado público de dispositivos y la selección siguen disponibles cuando el servidor permite esas lecturas.

Los controles administrativos están además dentro de un fieldset deshabilitado en Dev. Esto complementa los bloqueos existentes del cliente, IPC nativo y servidor; no los sustituye. Se comprobó que registrar, editar, diagnosticar, configurar credenciales o monitoreo continúa bloqueado. Las opciones específicas de DVR se ocultan al seleccionar una computadora u otro dispositivo no grabador.

## Archivos de implementación

| Archivo | Cambio |
|---|---|
| `frontend/index.html` | Tres paneles accesibles; traslado de controles originales; selector común, filtro de estado y grupos plegables. |
| `frontend/js/device-views.js` | Estado visual de pestañas, teclado, selección y mensajes de autorización; sin transporte ni solicitudes. |
| `frontend/js/inventory-app.js` | Integra la vista; conserva selección y datos ante fallas temporales; dirige los accesos existentes al panel correspondiente. |
| `frontend/js/dvr-inventory.js` | Filtro local por estado en la página recibida y mensaje restringido; sin nuevos endpoints. |
| `frontend/css/visual-stage1.css` | Pestañas, filtros ordenados, tarjetas compactas, grupos plegables y diseño adaptable. |
| `desktop/test/device-views.test.js` | Cinco regresiones nuevas de navegación, controles únicos, selección, datos anteriores, filtros y restricciones. |

Las versiones previas de los archivos de interfaz modificados están en `rollback/frontend/`. Los scripts de esta carpeta documentan la transformación local, no son instaladores del backend. La revisión sigue pendiente de aprobación: no se actualizaron verificadores de procedencia del backend para autorizar un paquete nuevo.

## Pruebas

| Prueba | Resultado |
|---|---|
| Suite completa del cliente, ejecución final | **208 aprobadas, 0 fallidas, 4 omitidas; 212 en total.** |
| Cinco pruebas nuevas | Todas aprobadas. |
| Tres pestañas internas | Solo un panel visible; teclado izquierda/derecha, inicio y fin. |
| Solicitudes al alternar pestañas en Tauri real | **0** durante la comparación controlada. |
| Conservación de equipo y filtros | Aprobada tras refresco, error temporal y navegación a Directorio técnico y regreso. |
| 1366 / 960 / 480 píxeles | Nueve combinaciones pestaña/resolución aprobadas; sin desbordamiento horizontal de la página. |
| HTTPS Windows → backend | Lecturas reales aprobadas con validación TLS normal. |
| IPC administrativo Dev | Los cuatro comandos devuelven `DEVELOPMENT_READ_ONLY`. |
| Escrituras y credenciales | POST rechazado localmente; ningún token enviado ni solicitud de escritura emitida durante el ensayo. |

Las cuatro omisiones siguen siendo integraciones opcionales Edge/PostgreSQL: cámaras por sucursal, inventario en release, inventario en desarrollo y reemplazo integral. No se ejecutaron contra producción ni se cuentan como aprobadas. Las pruebas aisladas usaron respuestas simuladas; el ensayo real solo consultó datos ya almacenados.

La comprobación nativa seleccionó el DVR de sucursal 65, navegó por las tres pestañas, conservó el filtro de sucursal y estado, simuló una desconexión únicamente en el cliente y comprobó la recuperación. No pulsó «Verificar ahora», «Verificar grabaciones» ni acciones administrativas. Durante la preparación se cerró una ejecución anterior de Dev del mismo proyecto que bloqueaba 1430 y su perfil WebView; no se intervino el ejecutable productivo.

Evidencias: `client-tests.log`, `NATIVE-DEV.json`, `LAYOUTS.json`, `FINAL-STATE.json` y `SHA256.json`. El error inicial de la prueba nativa fue una comprobación inadecuada de `isDisabled()` sobre el elemento fieldset; se sustituyó por la verificación de su propiedad `disabled` y se mantuvieron las comprobaciones efectivas de deshabilitación de los controles. Las validaciones finales aprobaron.

## Capturas Tauri real

| Resolución | Inventario DVR | Diagnósticos | Administración |
|---|---|---|---|
| 1366 | [Captura](captures/inventory-1366.png) | [Captura](captures/diagnostics-1366.png) | [Captura](captures/administration-1366.png) |
| 960 | [Captura](captures/inventory-960.png) | [Captura](captures/diagnostics-960.png) | [Captura](captures/administration-960.png) |
| 480 | [Captura](captures/inventory-480.png) | [Captura](captures/diagnostics-480.png) | [Captura](captures/administration-480.png) |

## Revisión y reversión

Desde `C:\Proyectos\la-plata-it-monitor`:

```powershell
npm run desktop:dev
```

Abrir Dispositivos. Para repetir la suite:

```powershell
npm run desktop:test
```

Producción conserva su ejecutable y acceso directo. SHA-256 del ejecutable: `bac751af380e9e7dbe7f9f38976c51f6c0eb4ab16633a7857dc899a5f1fffd03`. La carpeta administrativa Dev no existe y el puerto 1430 quedó libre al finalizar la validación.

Para descartar el rediseño local, cerrar Dev y restaurar solo los cinco archivos de interfaz modificados desde `rollback/frontend/`, tras revisar cambios posteriores. El módulo nuevo queda sin referencias al restaurar `inventory-app.js`. No se necesita revertir Ubuntu.

**No se modificaron Ubuntu, PostgreSQL, DVR, intervalos, reglas de incidencias, diagnósticos, perfiles de autorización, configuraciones, ejecutable o acceso directo de producción. Sin migraciones, dependencias nuevas ni push.**
