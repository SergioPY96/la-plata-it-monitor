# Rediseño visual — etapa 1, validación local

20/11/2026. **Implementado localmente y validado en Tauri real. No desplegado ni actualizado el acceso directo de producción.**

## Cambios

- **Panel general:** encabezado y navegación más claros, bloque de cobertura del inventario, estado del monitoreo y fecha de consulta; indicadores e incidencias existentes conservados. El explorador completo se trasladó a Sucursales para evitar repetir la misma tabla en ambas pantallas. Grabaciones/verificaciones y todos sus detalles siguen disponibles.
- **Sucursales:** explorador principal abierto, paginación de 20 filas y filtros existentes sobre todas las sucursales: local, estado e incidencias. Estados visuales Normal, Falla observada, Comprobación parcial, Sin verificar y Sin comunicación, además de Monitoreo deshabilitado. Se conserva la clasificación que entrega el servidor.
- **Ordenamiento:** número, prioridad observada y última comprobación, aplicado explícitamente a las filas de la página consultada. No se afirma que ordene toda la base. Se mantuvo la paginación/API existente sin introducir otra descarga completa cada 30 segundos.
- **Detalle:** seleccionar los equipos de una sucursal sincroniza su selector de cámaras. Se conservan enlaces a detalle técnico, incidencias y demás operaciones existentes. El directorio técnico de 65 locales, IP propuesta y habilitación sigue accesible en un desplegable.
- **Cámaras:** cobertura por DVR y estados independientes de señal/grabación; metadatos completos en «Evidencia técnica del canal». No se convirtió resolución o habilitación en señal confirmada. Los metadatos desplegados y el foco de lectura se conservan durante redibujados.
- **Continuidad:** un fallo temporal conserva resultados con advertencia de datos desactualizados. La renovación de sesión ya no reinicia filtros, paginación, sucursal ni equipos seleccionados. Respuestas tardías de solicitudes canceladas no reemplazan el contexto vigente.
- **Seguridad:** servidor distinto, revocación o rechazo 401/403 persistente restringen/limpian datos protegidos. Durante una renovación transitoria se deshabilitan acciones hasta recuperar autorización; no se amplían permisos ni se guardan claves en texto plano.

El refresco visual sigue usando datos almacenados; no se ejecutan diagnósticos por abrir o actualizar una pantalla. Se mantiene el período normal de 30 segundos y el retroceso existente hasta 120 segundos ante errores del panel. No se cambió ningún intervalo de dispositivos.

## Pruebas

| Comprobación | Resultado |
|---|---|
| Suite completa de escritorio | **195 aprobadas, 0 fallidas, 4 omitidas**, 199 pruebas totales. |
| Regresiones nuevas | Retención de resultados/contadores, renovación y paginación, clasificación/orden, lecturas sin escrituras, rechazo de permisos, estados de cámaras, foco/desplazamiento y evidencia técnica desplegada. |
| Compilación Windows | Cargo offline/locked, compilación debug local satisfactoria. No se cambió Rust ni configuración Tauri. |
| Tauri/WebView2 real | Ventana nativa con recursos compilados; WebView2 158.0.4370.33. |
| HTTPS y datos reales almacenados | Consulta por la API HTTPS de Ubuntu usando autorización DPAPI existente. Sin acceso directo a PostgreSQL ni modificación de datos/configuración. |
| Estado parcial real | 18 sucursales devueltas por el filtro; sucursal 01 con 8 canales, conservando 2 con señal y 6 no verificables en la lectura utilizada. No se modificó el piloto experimental. |
| Renovación real de autorización | Se simuló un único 401 de lectura en el cliente; el mecanismo nativo recuperó una sesión válida mediante DPAPI y recargó datos sin perder filtro ni cámaras. No se imprimieron ni persistieron tokens en evidencias. |
| Actualización periódica | Se observó un ciclo real de 30 s, conservando filtro, sucursal y metadatos abiertos. |
| Interrupción temporal | Fallo de consulta simulado únicamente en el cliente; tabla retenida como desactualizada y recuperación posterior satisfactoria. |
| Resoluciones | Panel y Sucursales a **1366, 960 y 480 px**, sin desbordamiento horizontal global. Tablas anchas mantienen desplazamiento interno. |
| Alertas | Contador activo **26 → 26** durante la validación; módulos y reglas de alertas no modificados. Las suites existentes de alertas, notificaciones y cámaras permanecen aprobadas. |
| Tráfico | Solo GET/OPTIONS desde la interfaz hacia datos guardados. Sin diagnósticos, búsquedas de grabaciones, escrituras de inventario ni tráfico del cliente hacia DVR. La recuperación nativa usa el mecanismo habitual de autorización del servidor. |
| Reversión | Copia de frontend y ejecutables anteriores verificada por SHA-256. Ejecutable release anterior intacto. |

Las cuatro pruebas omitidas son integraciones opcionales con PostgreSQL aislado (cámaras, dos listados DVR y reemplazo). No se preparó una base nueva para esta etapa exclusivamente de cliente. Esto no sustituye esas integraciones: la validación obligatoria con datos reales guardados se hizo a través de la API en Tauri.

La instantánea real utilizada informó 65 sucursales, 63 DVR y 64 equipos activos/habilitados. Son cifras fechadas, no constantes del diseño. Los contadores conservan sus fuentes anteriores: incidencias activas y observaciones guardadas no son necesariamente la misma medida.

Evidencias: [NATIVE-RESULTS.json](NATIVE-RESULTS.json), [client-tests.log](client-tests.log), [MANIFEST.json](MANIFEST.json) y [ROLLBACK-SHA256.json](ROLLBACK-SHA256.json).

## Capturas

| Pantalla | 1366 px | 960 px | 480 px |
|---|---|---|---|
| Panel general | [Captura](captures/panel-1366.png) | [Captura](captures/panel-960.png) | [Captura](captures/panel-480.png) |
| Sucursales | [Captura](captures/sucursales-1366.png) | [Captura](captures/sucursales-960.png) | [Captura](captures/sucursales-480.png) |

[Sucursal con comprobación parcial y cámaras](captures/sucursales-parcial-1366.png).

Las capturas usan información real interna; no contienen contraseñas ni tokens. No representan video en vivo. No se publicaron ni enviaron fuera del entorno de trabajo.

## Archivos operativos modificados

- `frontend/index.html`: organización, etiquetas y ubicación del explorador.
- `frontend/css/visual-stage1.css`: estilos locales de esta etapa, sin alterar los estilos base.
- `frontend/js/dashboard-app.js`: retención, renovación, filtros/orden y navegación.
- `frontend/js/branch-cameras.js`: continuidad, cobertura y metadatos desplegables.
- `frontend/js/desktop-app.js`: directorio retenido ante fallos de conexión, sin duplicar filas al recuperar.
- `frontend/js/inventory-app.js`: transmisión del contexto de renovación y sincronización de selección.
- `frontend/js/view-continuity.js`: conservación de foco, desplazamiento y desplegables durante el renderizado.
- `desktop/test/compact-dashboard.test.js` y `desktop/test/visual-stage1.test.js`: contrato de ubicación actualizado y nuevas regresiones.

Backend, migraciones, Rust, configuración Tauri, DVR, reglas de incidencias, intervalos y registros históricos **sin cambios**. No se utilizó SSH ni se instalaron componentes en Ubuntu. El cliente continúa teniendo cuatro entradas principales: las otras pantallas de la maqueta corresponden a etapas posteriores.

## Revisión y reversión

El ejecutable `preview/LaPlataITMonitor-visual-stage1-debug.exe` es un **candidato de desarrollo para revisión local**, no un instalador de producción. La validación lo ejecutó con perfiles WebView2 temporales separados del perfil operativo. No se alteró el acceso directo existente ni el ejecutable release previo.

Para repetir pruebas desde el proyecto:

```powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor\desktop'
npm test
```

`native-review.cjs` realiza lecturas reales autorizadas y renovación de sesión; no ejecutarlo como parte de un test automático indiscriminado. Requiere la confianza TLS y autorización DPAPI actuales. Las simulaciones de fallos afectan exclusivamente a la ventana de prueba.

Para descartar la propuesta local: cerrar solo el candidato de prueba y restaurar los cinco archivos frontend existentes modificados desde `rollback/frontend/`; retirar únicamente los dos nuevos archivos `css/visual-stage1.css` y `js/view-continuity.js` de esa revisión si se vuelve íntegramente al HTML anterior. Conservar otros cambios posteriores y verificar hashes antes de sobrescribir. No hace falta tocar Ubuntu ni PostgreSQL. Los ejecutables anteriores `rollback/previous-release.exe` y `rollback/previous-debug.exe` están conservados; el release original sigue intacto y puede continuarse usando sin restaurarlo.

Se dejaron los perfiles temporales `laplata-visual-stage1-*` en `%TEMP%`; las ventanas/procesos de prueba fueron cerrados. No se forzó limpieza de archivos bloqueados. No contienen claves administrativas exportadas; la autorización permanece bajo el mecanismo DPAPI existente.

Antes de actualizar producción corresponde revisar estas capturas y preparar un build release separado, repetir la comprobación de recursos y conservar el artefacto anterior. No se aprobó ni realizó esa actualización automáticamente. La validación de DPI ampliado y accesibilidad exhaustiva queda para la aceptación visual posterior.
