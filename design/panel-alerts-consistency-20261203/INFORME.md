# Coherencia de Panel general y Alertas

Fecha: 03/12/2026. Investigación y cambios exclusivamente locales, con los datos simulados existentes del laboratorio. Sin despliegue.

## Causa comprobada

1. `/incidents/overview.summary.cameras_no_signal` cuenta incidencias automáticas de señal **abiertas**, no pérdidas actualmente verificadas. Su SQL cuenta filas de incidencias no resueltas de equipos activos. El Panel lo presentaba como «Cámaras sin señal» y además describía las filas como confirmadas.
2. Alertas utiliza `classifySignalIncident`: exige evidencia guardada reciente, del equipo y canal correctos, de origen automático y con monitoreo efectivo; distingue pérdida explícita de señal, resultado desconocido y recuperación pendiente. Una incidencia abierta no garantiza evidencia actual suficiente.
3. En el laboratorio hay tres incidencias abiertas. El monitoreo efectivo está deshabilitado; una evidencia no corresponde a la configuración actual y las otras son antiguas. Alertas las mantiene como pendientes. No existe evidencia para cerrar ninguna ni para afirmar tres pérdidas actuales.
4. La auditoría inicial encontró el filtro de evidencia en **confirmed**, con categoría **signal**. Por ello el listado ocultaba las tres pendientes. No era ausencia de incidencias. Los valores iniciales del HTML ya incluían ambos grupos; ese filtro correspondía al estado seleccionado durante el uso. Se conserva la selección del usuario, pero ahora se hace explícita y puede quitarse con una acción clara.
5. La cobertura mostraba «DVR monitoreados» a partir de `monitored_dvrs`, que representa configuración habilitada. La API también proporciona `effective_dvrs`, que representa ejecución efectiva. En el laboratorio hay un DVR configurado, pero cero efectivos porque el programador global está deshabilitado.

Evidencia previa: `AUDIT-BEFORE.json`. Este inventario contiene cinco DVR ficticios, incluidos registros agregados durante las pruebas del usuario; no representa los 63 DVR de producción.

## Presentación corregida

- El Panel conserva sus indicadores principales. Incidencias y sucursales se etiquetan como **abiertas/con incidencias**, sin afirmar que todas las fallas estén confirmadas actualmente.
- Cámaras muestra **pérdidas confirmadas** y, por separado, las incidencias con verificación pendiente y el total abierto. En el caso reproducido: **0 confirmadas, 3 pendientes, 3 abiertas**.
- La vista previa de seis incidencias identifica las cámaras pendientes sin presentarlas como pérdidas actuales. Alertas conserva el seguimiento completo, detalles e historial.
- Se reutiliza `classifySignalIncident`, sin modificarla. Panel y Alertas comparten el lector de evidencia guardada y su caché; el tiempo original de recepción se conserva, evitando rejuvenecer evidencia reutilizada.
- El Panel recorre las páginas de incidencias abiertas con el lector existente y sus límites de seguridad. No publica como completo el resultado truncado a cien registros.
- Se separan conexión HTTPS, monitoreo configurado, monitoreo efectivo, hora de consulta al servidor y fecha de comprobación guardada. Esta última es la más reciente **entre las sucursales de la página consultada**, sin atribuirla a todo el inventario.
- Alertas comienza en todas las sucursales/categorías, abiertas y en seguimiento, ambos grupos de evidencia. Las actualizaciones posteriores conservan los filtros elegidos.
- Los filtros activos tienen una explicación visible. Si ocultan resultados, el mensaje indica que puede haber incidencias fuera del listado. **Ver todas las abiertas** restablece únicamente los filtros del listado activo, sin alterar los filtros del historial.
- Ante error se conservan los datos anteriores y se marcan como desactualizados. Un fallo inicial mantiene «—», sin convertirlo en cero ni Normal.

**Dos conceptos distintos:** las primeras observaciones pendientes de doble confirmación, devueltas en `pending_confirmations`, siguen existiendo por separado. No se suman ni confunden con las incidencias ya abiertas cuya evidencia actual requiere verificación.

## Alcance y lecturas

La integración nueva está condicionada a `policy.authenticationLab`. Los comportamientos anteriores conservan sus valores por defecto; el cliente instalado no se modificó.

Se usan exclusivamente GET de datos almacenados: incidencias, inventario resumido y diagnóstico guardado. El lector exige contratos `read_only:true` y `network_requests:0`, y limita las lecturas de detalle a dos simultáneas. La caché evita releer detalles cuando no cambia la observación/configuración; las clasificaciones se recalculan con la edad real. La lectura del inventario resumido se mantiene para invalidar esa caché. No se ejecutan diagnósticos, solicitudes ISAPI ni escrituras por navegar.

No se modificó SQL, backend operativo, reglas de detección, doble confirmación, recuperación o historial. Una lectura positiva con recuperación aún pendiente sigue siendo pendiente en la presentación.

## Archivos

- `frontend/js/summary-evidence.js`: resumen y etiquetas de evidencia del Panel.
- `frontend/js/alerts-app.js`: proyección visual opcional desde evidencia guardada, vista previa y errores.
- `frontend/js/dashboard-app.js`: diferencia configurado/efectivo y fechas de consulta/comprobación, en el perfil nuevo.
- `frontend/js/signal-workspace.js`: filtros iniciales explícitos, aviso y restablecimiento local.
- `frontend/js/inventory-app.js`, `incidents-app.js`: integración local y lector compartido.
- `frontend/css/workspace-layout.css`: colores de pendientes y distribución del aviso de filtros.
- `desktop/test/summary-evidence.test.js`: seis regresiones nuevas.
- Revisión de procedencia local y su hash, sin aprobar despliegue. Revisión previa conservada en esta carpeta. El snapshot anterior de `dashboard-app.js` se conserva solamente después de coincidir con el SHA-256 ya fijado por el verificador; no se omiten controles.

## Pruebas

| Validación | Resultado |
|---|---|
| Suite backend | 541 aprobadas, 0 fallidas, 42 integraciones opcionales omitidas |
| Suite cliente | 287 aprobadas, 0 fallidas, 4 integraciones opcionales omitidas |
| Regresiones nuevas | 6, incluidas en las 287 |
| Casos | Evidencia fresca, desconocida, antigua, monitoreo inactivo, recuperación pendiente, fallo inicial, desconexión tras datos válidos y 105 incidencias paginadas |
| Tauri real | Panel y Alertas coinciden en 0 confirmadas y 3 pendientes; lista inicial incluye las tres; filtro confirmado muestra cero con explicación |
| Actualización/filtros | Filtros conservados tras actualizar; quitar filtros recupera todas las abiertas; filtros históricos conservados |
| Integridad | Mismos IDs, estados y fechas de incidencias antes y después; sesión y URL sin cambios |
| Resoluciones | 1366, 960 y 480 px; sin desbordamiento horizontal de página |

Las omisiones son integraciones opcionales no habilitadas; no cuentan como aprobaciones. No se hicieron pruebas físicas de reinicio ni despliegue protegido por tratarse de una modificación local de presentación.

## Capturas y resultado

| Pantalla | 1366 px | 960 px | 480 px |
|---|---|---|---|
| Panel general | [Ver](captures/panel-1366.png) | [Ver](captures/panel-960.png) | [Ver](captures/panel-480.png) |
| Alertas | [Ver](captures/alerts-1366.png) | [Ver](captures/alerts-960.png) | [Ver](captures/alerts-480.png) |

Tauri Dev queda abierto en **Alertas**, mostrando las incidencias abiertas sin filtro de evidencia restrictivo. El Panel está disponible en el menú lateral. Comando: `npm run desktop:dev`.

Ubuntu, PostgreSQL operativo, producción Windows, monitoreo, intervalos, DVR y autorizaciones reales permanecen intactos. No se realizó despliegue ni push.
