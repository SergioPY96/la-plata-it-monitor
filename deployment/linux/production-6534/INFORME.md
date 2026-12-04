# Etapa 6.5.34 — Panel principal compacto

Implementado y revisado el 09/11/2026, horario America/Asuncion.

## Entrega

- Ejecutable: `C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-6534.exe`.
- Acceso directo del escritorio actualizado a la versión nueva.
- Aplicación abierta y ventana verificada con el encabezado del panel nuevo.
- Compilación Tauri con recursos incorporados y política de producción (`__LA_PLATA_DEV__=false`), mediante `build --debug --no-bundle --ci -- --locked --offline`.

## Cambios

Se redujeron el encabezado, los márgenes y los textos de presentación. El resumen de monitoreo y alertas se unificó en seis tarjetas: sucursales, DVR monitoreados, incidencias activas, sucursales con problemas, cámaras sin señal y HDD con fallas.

La tabla principal muestra sucursal, equipo/IP, falla/cámara y estado. Cada falla permite abrir su detalle e historial. La vista compacta presenta hasta seis incidencias actuales y conserva el acceso a la lista completa.

La configuración del servidor quedó en el encabezado. La exploración de sucursales/equipos y las verificaciones de grabaciones quedaron en paneles desplegables. Se conservaron filtros, acciones administrativas, historial, avisos y autorizaciones existentes.

El diseño se adaptó a 960×720, 1280×800 y 480 px de ancho. Los colores destacan problemas confirmados y mantienen neutros los indicadores sin incidencias.

## Datos y actualización

Se reutilizan las APIs HTTPS existentes del backend 6.5.33. Los valores de las seis tarjetas se cotejaron contra sus respuestas reales. La tabla utiliza los datos guardados de incidencias automáticas activas y omite episodios de dispositivos reemplazados en la vista compacta.

Las consultas periódicas permanecen a 30 segundos. El botón Actualizar renueva el resumen y las incidencias. Los errores conservan la evidencia previa con un aviso de datos antiguos. El cliente mantiene sus lecturas separadas de las acciones administrativas y de los diagnósticos de DVR.

La revisión visual mostró 65 sucursales, cuatro DVR monitoreados y tres incidencias de señal distribuidas en dos sucursales. Son valores del momento de la captura: 08/canales 04 y 02; 26/canal 08.

## Validación

- **40 pruebas de interfaz aprobadas**, sin fallos ni omisiones: resumen, inventario, navegación, autorización, tabla compacta, enlaces, recuperación, error y límites.
- **Cinco comprobaciones nativas aprobadas** contra Ubuntu real: seis indicadores y política de producción; tabla y acceso al historial; exploración y filtros; actualización automática; distribución adaptable.
- Sin errores JavaScript observados, consultas directas a DVR ni solicitudes de diagnóstico desde las nuevas lecturas.
- En 960×720 se verificó que los seis indicadores y la tabla con las incidencias actuales estuvieran dentro de la vista inicial.
- En 480 y 1280 px se comprobó ausencia de desbordamiento horizontal de la página.

Evidencias: `evidence/regression-tests.log`, `native-results.json`, `live-counts.json`, `panel-960.png`, `panel-1280.png`, `panel-480.png` y `opened-window.png`. La última imagen se tomó directamente de la ventana de la aplicación.

Los archivos originales se conservaron en `baseline/` y el acceso directo anterior en `previous-shortcut.lnk`.

## Archivos principales

- `frontend/index.html`.
- `frontend/css/dashboard.css`.
- `frontend/js/dashboard-app.js`, `alerts-app.js`, `inventory-app.js`.
- `desktop/test/compact-dashboard.test.js`.
- Registro de procedencia y exclusión de los archivos de validación del paquete general.
