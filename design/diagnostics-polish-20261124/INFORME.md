# Pulido de Diagnósticos — revisión local, 24/11/2026

## Resultado

Se refinó la estructura existente, conservando selector de DVR, cuatro tarjetas, tres acciones y siete apartados. El cambio permanece exclusivamente en el cliente Dev, con autorización independiente de solo lectura. No se desplegó ni se modificó Ubuntu.

Las tarjetas conservan altura, márgenes y tipografía consistentes. La fecha común aparece en el encabezado; una tarjeta muestra otra fecha únicamente cuando corresponde a una medición diferente, como el reloj. Se utiliza una aclaración común de resultados guardados y horario de Paraguay. Las acciones tienen una jerarquía visual clara; Verificar ahora continúa deshabilitado y omite toda ejecución en Dev.

La presentación diferencia Normal, Falla confirmada, Comprobación parcial, Sin verificar y Sin comunicación. Un resultado de falla observado sin confirmación sigue identificado como Falla observada; no se convierte en confirmado por un color. El rojo requiere una incidencia activa de la causa correspondiente o evidencia explícita de HDD confirmada. Las incidencias resueltas no son evidencia de una falla actual ni de que el estado técnico actual sea Normal.

## Navegación y datos

- Ampliar/cerrar apartados, navegar entre Inventario/Diagnósticos o utilizar el teclado no añade consultas. Se conserva la consulta guardada al seleccionar un equipo que ya existía en la versión anterior; no ejecuta ISAPI.
- No cambió el temporizador existente de 30 segundos ni los criterios de consulta de snapshots. Se conservan los apartados abiertos, el DVR seleccionado y los datos durante el refresco.
- Los apartados se cierran inicialmente al cambiar de DVR; Ver historial los abre explícitamente cuando corresponde.
- La respuesta del estado guardado se valida antes de sustituir datos anteriores. Una respuesta sin lista de incidencias no se presenta como cero incidencias.
- Los errores temporales conservan la consulta anterior y la marcan desactualizada; un rechazo de autorización retira los datos protegidos conforme al mecanismo existente.
- El texto del historial queda dentro de su apartado y deja de ocupar espacio al cerrarlo. Las comprobaciones históricas no sustituyen el resumen técnico reciente.

## Incidencias e historial

El encabezado del apartado muestra por separado el número de activas y resueltas. Dentro se presentan dos listas, con las resueltas en estilo neutro. Se muestran apertura y recuperación/resolución en horario de Paraguay. El término recuperación/resolución evita atribuir una recuperación física a una resolución administrativa.

La API de estado guardado limita su snapshot a 50 incidencias. Si indica registros pendientes, el resumen muestra un límite inferior o «No determinado», sin inventar totales. La nueva consulta explícita de registros utiliza el endpoint GET existente `/incidents`, con `device_id`, filtro y páginas de 50; permite recorrer todos los registros sin cambiar permisos. Ampliar el apartado o cambiar el filtro no consulta por sí solo: se pulsa Consultar registros. Los contadores de una vista paginada corresponden a los registros consultados y se califican si la consulta es parcial.

La sección de historial de diagnósticos conserva su paginación existente. Historial anterior aparece únicamente dentro de ella cuando existe otra página. No se eliminan registros ni funcionalidades.

## Validación

| Comprobación | Resultado |
|---|---|
| Suite completa del cliente | **228 aprobadas, 0 fallos, 4 integraciones opcionales omitidas** |
| Nuevas pruebas | Confirmación/colores; activas frente a resueltas; ausencia de consultas al ampliar; preservación de apartados; fechas; páginas explícitas y límites |
| Tauri real | Datos guardados de 63 DVR disponibles; casos normal, con falla, parcial y sin comunicación contrastados con la API |
| Resoluciones | 1366, 960 y 480 px, sin desbordamiento horizontal del documento |
| Accesibilidad | Navegación por Tab, salto del botón deshabilitado, activación de summary con Enter, foco visible y textos/etiquetas contrastados visualmente |
| Actualización existente | Más de 30 segundos conservando DVR, apartados, foco y desplazamiento |
| Seguridad | Cuatro comandos administrativos rechazados; sin diagnósticos manuales ni escrituras de inventario |

Las cuatro omisiones son las integraciones opcionales preexistentes; no se presentan como aprobadas. No se ejecutaron pruebas contra PostgreSQL operativo ni se interrumpió el servidor para simular una desconexión. Las regresiones locales existentes cubren errores transitorios y pérdida de autorización.

La prueba inicial del desplazamiento detectó una diferencia tras la navegación y consulta del historial. Se trasladó su aviso al propio apartado y se midió después de estabilizar el layout del navegador, manteniendo la aserción de tolerancia de dos píxeles. La pasada final dio desplazamiento **315 → 315**, posición del botón **329,03125 → 329,03125** y altura del documento **1585 → 1585**. Evidencia: `REFRESH-OBSERVATION.json`. No se relajó esa aserción.

Una reapertura rápida del ensayo encontró un proceso Dev sin ventana y un error local de WebView2 `0x8007139F`. Se identificó y terminó exclusivamente ese proceso huérfano por su ruta exacta `desktop-preview/target/debug`; no se tocaron WebViews de producción ni otras aplicaciones. La validación posterior de Tauri terminó correctamente.

Los casos reales, IDs de comprobación, contadores y pruebas de foco/apartados figuran en `NATIVE-REVIEW.json`. Las respuestas comparativas son lecturas almacenadas (`network_requests:0`), no nuevas comprobaciones a DVR. El intercambio de sesión lectora existente se mantiene; no se cambiaron credenciales ni archivos DPAPI.

## Archivos modificados

- `frontend/index.html`: aclaración común, listas separadas, navegador de incidencias y mensaje del historial dentro del apartado.
- `frontend/css/visual-stage1.css`: compactación, coherencia de tarjetas, tonos discretos, foco y estilos de histórico.
- `frontend/js/diagnostic-presentation.js`: tonos basados en evidencia e indicación de conteos parciales.
- `frontend/js/diagnostics-app.js`: fechas sin repetición, estado de apartados, listas/páginas explícitas y validación del contrato.
- `frontend/js/device-views.js`: retirada del aviso repetido.
- `desktop/test/diagnostic-polish.test.js`: tres regresiones nuevas, incluidas en la suite completa.

Se conservaron snapshots anteriores en `rollback/`. No se actualizaron verificadores de procedencia ni se preparó un paquete productivo.

## Capturas y revisión

- [1366 px](captures/diagnostics-1366.png).
- [960 px](captures/diagnostics-960.png).
- [480 px](captures/diagnostics-480.png).
- [Incidencias históricas y foco](captures/incidents.png).
- [Detalles técnicos](captures/technical-details.png).
- [Historial](captures/history.png).

Se deja abierto el cliente Dev en Diagnósticos con la sucursal 01 y resultados guardados reales. Puede ejecutarse normalmente con:

```powershell
Set-Location C:\Proyectos\la-plata-it-monitor
npm run desktop:dev
```

Para revertir únicamente este pulido, cerrar Dev y recuperar los cinco archivos frontend de `rollback/frontend/`. El módulo de pruebas nuevo no es necesario para la ejecución. No recuperar archivos DPAPI ni modificar el binario instalado.

El ejecutable productivo conserva SHA-256 `BAC751AF380E9E7DBE7F9F38976C51F6C0EB4AB16633A7857DC899A5F1FFFD03`; su acceso directo permanece intacto. No hubo cambios SSH/Ubuntu/PostgreSQL, intervalos, diagnósticos backend, reglas de incidencias, configuraciones de DVR ni push.
