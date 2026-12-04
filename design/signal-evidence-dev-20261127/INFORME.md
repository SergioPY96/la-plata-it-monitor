# Alertas: evidencia actual de cámaras — Tauri Dev

## Resultado

Implementación y validación exclusivamente en desarrollo local. Tauri Dev queda abierto en **Alertas → Incidencias de cámaras**, con ambos grupos disponibles y el perfil `com.laplata.itmonitor.dev` / DESARROLLO · SOLO LECTURA.

En la validación final del **27/11/2026 09:06:50, Paraguay**, se muestran:

| Grupo | Cantidad |
|---|---:|
| Pérdida de señal confirmada | **18** |
| Incidencia abierta · Verificación pendiente | **11** |
| Total de incidencias originales de cámaras | **29** |

Los valores no están codificados en la interfaz: se calculan con incidencias activas y observaciones guardadas devueltas por el servidor. La prueba con el archivo de auditoría reproduce 18/11; Tauri real confirmó los mismos números con GET actuales. La API devolvía además una incidencia de conexión, por lo que el total general era **30**, sin mezclarla con las 29 de cámaras ni eliminarla.

**No se desplegó a producción.** Ubuntu, PostgreSQL, DVR, intervalos, reglas e incidencias no fueron modificados. No hubo migraciones ni diagnósticos adicionales. El ejecutable Windows r4 y el acceso directo mantienen sus SHA-256 anteriores.

## Presentación y clasificación

- Nuevo bloque de dos contadores/filtros en Alertas. La tarjeta general de cámaras mantiene el total de incidencias abiertas; la separación describe su evidencia actual.
- Botones y selector para ambos grupos, combinables con sucursal y estado. No se duplican registros: el conjunto activo existente continúa deduplicado por ID.
- Cada canal muestra clasificación, motivo, fecha de última evidencia y fecha de última pérdida. La antigüedad de una incidencia no se presenta como pérdida continuamente comprobada.
- PAL y resolución Lite permanecen no verificables cuando faltan flags de señal. Habilitación, grabaciones y resolución no se convierten en prueba de imagen.
- Una señal positiva aislada se presenta como recuperación pendiente; no se cierra ni reclasifica a Normal la incidencia desde el cliente.
- Se exige evidencia automática explícita, reciente, del DVR/canal correcto. Se respetan los motivos de la proyección existente del servidor: configuración distinta, comprobación incompleta, interrupción, canal deshabilitado, error de comunicación o datos antiguos.
- El envejecimiento utiliza fechas/intervalos del servidor y tiempo monotónico transcurrido en el cliente; no depende de que el reloj Windows coincida exactamente con Ubuntu. La frescura conserva el umbral de la proyección existente: max(120 s, dos intervalos + 30 s).
- Las incidencias, su severidad persistida, estado e historial no se mutan. Los colores y textos diferenciados son exclusivamente de presentación.

## Lecturas y carga del cliente

La API de incidencias no contiene evidencia actual por canal. Se reutilizan exclusivamente rutas ya disponibles para el lector:

1. GET de incidencias activas, con su paginación completa existente.
2. `/inventory/dvr-overview?limit=65&offset=0`, para detectar si cambió el último diagnóstico, configuración o estado de monitoreo.
3. `/devices/{id}/diagnostic-overview`, únicamente para DVR con incidencias de señal cuya observación haya cambiado o aún no esté en la caché local.

Los contratos deben declarar `read_only=true`, `network_requests=0` y una identidad de DVR/canal válida. Hay máximo **dos lecturas detalladas concurrentes**. La evidencia se guarda solo en RAM del cliente Dev y se limpia al cambiar de servidor/perfil; no se almacenan claves ni tokens permanentes en el frontend.

Las lecturas nuevas de evidencia se realizan únicamente cuando Alertas está visible. Los filtros no hacen solicitudes. La actualización de 30 s y los reintentos limitados existentes se conservan. En el ensayo inicial hubo **14 lecturas detalladas iniciales**, y luego solo una adicional por entrar al diagnóstico de un DVR: 15 en total frente a seis consultas ligeras de inventario, no 14 lecturas detalladas por cada actualización.

Ante error se conservan los datos y filtros, marcados como desactualizados. Sin una primera consulta satisfactoria de evidencia los nuevos contadores muestran guiones, no ceros inventados. No se utilizan observaciones almacenadas como confirmaciones nuevas del motor.

## Validación

| Comprobación | Resultado |
|---|---|
| Suite completa final del cliente | **250 aprobadas, 0 fallidas, 4 omitidas**, 254 casos |
| Nuevos casos de clasificación/caché/interfaz | **8 aprobados**, incluidos en la suite |
| Archivo real de auditoría | 29 incidencias → 18 confirmadas / 11 pendientes; originales intactas |
| Tauri real con lector y HTTPS existentes | Aprobado |
| API actual frente a contadores de pantalla | Coincidentes |
| Sucursal 07 | Sus cuatro incidencias siguen abiertas y pendientes; PAL no se transforma en recuperación |
| Filtros locales | Sin nuevas llamadas; selección y registros sin duplicación |
| Alertas → DVR/canal → Alertas | Filtros conservados; diagnóstico manual deshabilitado |
| Error de comunicación simulado solo en el cliente | Conserva datos y muestra desactualización; recupera al reintentar |
| Actualización de 30 s | Observada, con filtros y foco conservados |
| Lectura después del plazo nominal de sesión corta | Satisfactoria a los **402 segundos** del inicio del ensayo; filtros conservados |
| Permisos del lector | `read_only=true`, `write_enabled=false`; escritura bloqueada localmente antes de salir |
| Nuevas llamadas ISAPI | Ninguna: rutas de datos guardados, sin POST de diagnóstico/grabaciones |
| Viewports WebView2/Tauri 1366, 960 y 480 px | Sin desbordamiento de página; tabla con desplazamiento horizontal interno |
| Producción Windows | Ejecutable r4 y acceso directo con hashes sin cambios |

Las cuatro omisiones son integraciones opcionales preexistentes de Edge/PostgreSQL aislado, activadas mediante `TEST_REPLACEMENT_E2E=1`: cámaras por sucursal, dos variantes de inventario DVR y reemplazo integral. No se ejecutaron ni se presentan como aprobadas en esta entrega; no se usó PostgreSQL productivo como laboratorio. Se validó la nueva vista en Tauri real mediante consultas permitidas.

Los ensayos iniciales registraron dos problemas del arnés: comparación del total general (30) con el subconjunto de cámaras (29), y cierre del servidor Dev al terminar el proceso lanzador de una prueba fallida. Se corrigieron el alcance de la comparación y la ejecución independiente de `npm run desktop:dev`. La validación final utiliza las fuentes oficiales, sin interceptores de prueba activos. También se corrigió la codificación de las etiquetas incorporadas y se verificaron sus textos exactos.

## Capturas

Capturas del WebView2 de Tauri real, con datos actuales almacenados; no son maquetas:

- [Clasificación y canales — 1366 px](captures/evidence-1366.png)
- [Clasificación — 960 px](captures/evidence-960.png)
- [Clasificación — 480 px](captures/evidence-480.png)
- [Alertas completas, encabezado — 1366 px](captures/alerts-1366.png)
- [Sucursal 07, cuatro incidencias pendientes](captures/sucursal07-full.png)
- [Conservación de datos ante fallo simulado](captures/stale.png)

## Archivos y reversión local

Modificados: `frontend/index.html`, `frontend/css/visual-stage1.css`, `frontend/js/incidents-app.js`.

Creados: `frontend/js/signal-evidence.js`, `frontend/js/signal-workspace.js`, `desktop/test/signal-evidence.test.js`, y evidencias/ensayos de esta carpeta.

Se reutiliza mediante composición `frontend/js/alert-workspace.js`, **sin modificar su código**. La activación visual se limita a la política nativa de desarrollo; el cliente productivo no activa este bloque.

Las fuentes anteriores se conservan en `rollback/frontend/`. Para revertir solo el desarrollo, cerrar su ventana/CLI, restaurar esas fuentes y reiniciar `npm run desktop:dev`; los nuevos módulos quedarían sin uso. No hay nada que revertir en Ubuntu, PostgreSQL, credenciales ni accesos directos.

El ejecutable productivo sigue siendo `artifacts/LaPlataITMonitor-visual-20261124-r4.exe`, SHA-256 **22cfcbb4835f0dbd235bfd2eaf4f582984c7b0eb95e317f0644a3e19ea65e8d3**. `PRODUCTION-BEFORE.json`, `PRODUCTION-AFTER.json` y `SOURCE-HASHES.json` documentan el alcance. **Producción queda pendiente de aprobación.**
