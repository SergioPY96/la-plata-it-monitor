# Directorio técnico independiente — validación local

Implementación del 20/11/2026, revalidada el **23/11/2026**. Cambio exclusivo del frontend Windows/Tauri; sin despliegue.

## Resultado

Se creó la pestaña **Directorio técnico** y se trasladó el único listado técnico existente. Conserva las 65 sucursales, número, nombre, IP predeterminada propuesta del DVR y habilitación. La IP propuesta no se presenta como prueba de disponibilidad ni como inventario de todos los DVR de una sucursal.

**Sucursales** conserva el estado observado del monitoreo, sus filtros, ordenamiento y consulta de cámaras. No contiene una segunda copia del directorio técnico. Dispositivos conserva su inventario y funciones existentes.

El directorio incorpora búsqueda local por número exacto (con o sin cero inicial), nombre sin distinción de tildes/mayúsculas e IP; filtro de habilitación, contador de coincidencias y mensaje de búsqueda vacía. No consulta el backend al escribir o cambiar filtros.

El directorio actualiza únicamente las lecturas existentes de salud y sucursales cada 30 segundos mientras está visible. Al salir o minimizar se detiene su temporizador; también se detienen las actualizaciones de vistas que quedan ocultas. No inicia diagnósticos, escaneos ni consultas ISAPI. Los filtros, navegación, selección de cámaras y desplazamiento del directorio se conservan. Ante errores se retienen las filas con marca de datos desactualizados. Cambiar o borrar la dirección del servidor descarta el directorio anterior.

## Archivos

| Archivo | Cambio |
|---|---|
| `frontend/index.html` | Nueva pestaña; traslado de tabla, mensaje y botón de actualización; filtros y estado vacío. |
| `frontend/js/technical-directory.js` | Presentación, búsqueda, filtro, navegación y actualización de solo lectura. |
| `frontend/js/desktop-app.js` | Conecta el directorio con las lecturas existentes; carga/error y limpieza. |
| `frontend/js/dashboard-app.js` | Detiene actualizaciones al navegar al directorio. |
| `frontend/js/branch-cameras.js` | Reconoce la pestaña nueva sin perder selección. |
| `frontend/js/dvr-inventory.js` | Detiene actualizaciones cuando Dispositivos queda oculto. |
| `frontend/js/incidents-app.js` | Oculta el directorio al abrir incidencias desde enlaces internos. |
| `frontend/css/visual-stage1.css` | Filtros adaptables y tabla con desplazamiento interno. |
| `desktop/test/technical-directory.test.js` | Filtros combinados, navegación, actualización, selección, desconexión y recuperación. |
| `desktop/test/frontend-integration.test.js` | Indicador de carga verificado en el directorio, su nuevo propietario. |

Las copias de los archivos de interfaz anteriores están en `rollback/frontend/`. Los scripts y registros de esta carpeta documentan la implementación y validación local; no son instaladores de producción.

## Pruebas

- Suite completa del cliente: **203 aprobadas, 0 fallidas y 4 omitidas** de 207. Las omisiones son integraciones opcionales Edge/PostgreSQL; no se cuentan como aprobadas.
- Tres pruebas nuevas del directorio: aprobadas. Se verificaron 65 filas, búsqueda por número/nombre/IP, habilitación, búsqueda vacía, conservación de filtros y desplazamiento, temporizador de 30 segundos, selección de cámara y datos desactualizados con recuperación.
- Integración de conexión y directorio: 12 pruebas aprobadas.
- Tauri Dev real mediante el mismo lanzador de `npm run desktop:dev`: origen fijo `http://127.0.0.1:1430`, perfil `com.laplata.itmonitor.dev`, HTTPS válido y datos reales almacenados del backend.
- Se comprobaron las 65 filas, navegación, búsquedas, filtros, actualización y desconexión/reconexión. Los cuatro comandos administrativos nativos se rechazan, los GET no envían Authorization y las escrituras se bloquean antes de la red.
- Resoluciones reales del WebView: **1366, 960 y 480 píxeles**, sin desbordamiento horizontal de la página; las tablas conservan desplazamiento interno. Evidencia en `LAYOUTS.json` y `captures/`.

El 23/11 se repitieron la suite completa y el ensayo Tauri real: ambos finalizaron correctamente. Se observó la actualización automática real de 30 segundos conservando la búsqueda y la cámara/sucursal 65 seleccionada, además de navegación, filtros, modo de lectura, desconexión y recuperación. Las capturas fueron renovadas. `NATIVE-DEV.json` contiene la fecha y las rutas consultadas, sin tokens ni cuerpos de respuesta; `FINAL-STATE.json` registra la conservación del acceso directo y ejecutable productivos. No quedó una instancia de prueba escuchando en 1430.

Al comenzar, el puerto 1430 estaba ocupado por una ejecución anterior del mismo proyecto Dev. Se identificaron su comando y ejecutable; se cerró esa instancia y sus procesos WebView huérfanos del perfil `.dev`, que impedían crear otro WebView (HRESULT 0x8007139F). No se cerró el cliente instalado. Después la validación nativa aprobó.

## Capturas

| Ancho | Directorio técnico | Sucursales |
|---|---|---|
| 1366 | [Captura](captures/directory-1366.png) | [Captura](captures/branches-1366.png) |
| 960 | [Captura](captures/directory-960.png) | [Captura](captures/branches-960.png) |
| 480 | [Captura](captures/directory-480.png) | [Captura](captures/branches-480.png) |

## Seguridad y producción

Se conserva el indicador **DESARROLLO · SOLO LECTURA** y el aislamiento de almacenamiento y autorizaciones. No se tocaron archivos DPAPI. No se cambiaron permisos ni autenticación. Las únicas consultas al servidor durante esta etapa fueron lecturas HTTPS de la aplicación.

No se accedió por SSH ni se modificaron Ubuntu, PostgreSQL, DVR, intervalos, reglas de incidencias o resultados históricos. No hay migraciones ni dependencias nuevas. No se modificó el acceso directo productivo. El ejecutable instalado conserva SHA-256 `bac751af380e9e7dbe7f9f38976c51f6c0eb4ab16633a7857dc899a5f1fffd03`.

Esta revisión visual está pendiente de aprobación; no se registró como paquete autorizado para desplegar ni se alteraron los verificadores de procedencia del backend para admitirla. No se realizó push.

Para revisar localmente desde `C:\Proyectos\la-plata-it-monitor`:

```powershell
npm run desktop:dev
```

Para repetir las pruebas del cliente:

```powershell
npm run desktop:test
```

La producción anterior continúa disponible. No requiere reversión del servidor: para descartar esta propuesta, cerrar Dev y restaurar únicamente los archivos de interfaz desde las copias de esta carpeta, previa revisión de posibles cambios posteriores.
