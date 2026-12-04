# Configuración → Conexión al servidor

Fecha: 03/12/2026. Alcance: desarrollo local; sin despliegue.

## Implementación

«Configuración» del menú lateral abre una pantalla con el apartado **Conexión al servidor**, la URL actual, el estado de conexión y los botones originales **Guardar y conectar** y **Borrar dirección**. Se retiró el desplegable «Servidor» de la barra superior del nuevo perfil.

Se traslada el mismo nodo `server-form`, con sus campos, mensajes y listeners instalados por `initializeApp`. La clase de formulario flotante se sustituye por presentación estática. No hay un segundo formulario, almacenamiento nuevo ni implementación alternativa de conexión.

El estado de la pantalla refleja el texto y estado reales de `server-status` mediante observación del DOM, sin realizar otra petición. Se conservan errores, estado de conexión, validación HTTPS, rechazo de credenciales/parámetros en URL y comportamiento de guardado/borrado. Entrar o salir de Configuración no envía el formulario ni altera la autorización. La navegación conserva los filtros y estados de los módulos existentes.

**Restricción conservada:** el laboratorio de autenticación fija su URL al HTTPS loopback; el campo sigue siendo de lectura y Guardar/Borrar siguen deshabilitados. La pantalla explica esta condición. La reorganización no habilita conexión del laboratorio al servidor operativo. Las operaciones normales de guardado, conexión y borrado se probaron con servicios y almacenamiento simulados, utilizando los handlers originales.

La aplicación instalada y los perfiles anteriores no montan este diseño. Se mantienen sus controles originales.

## Archivos

- `frontend/js/connection-settings-screen.js`: pantalla, traslado del formulario, navegación y reflejo del estado.
- `frontend/js/workspace-layout.js`: integra la nueva pantalla con el botón lateral.
- `frontend/css/workspace-layout.css`: presentación estática adaptable y selección del menú.
- `desktop/test/connection-settings-screen.test.js`: cinco pruebas nuevas.
- `desktop/test/workspace-layout.test.js`: expectativa de navegación actualizada; conserva las comprobaciones de permisos.
- Revisión local de procedencia y su hash actualizados para las fuentes; sin autorizar despliegue. Revisión previa conservada en `CLIENT-SUCCESSION-before.json`.

No se modificaron `desktop-app.js`, `backend-config.js`, servicios del backend, SQL, autenticación nativa ni configuración de producción.

## Pruebas

| Validación | Resultado |
|---|---|
| Suite backend completa | 541 aprobadas, 0 fallidas, 42 integraciones opcionales omitidas |
| Suite cliente completa | 281 aprobadas, 0 fallidas, 4 integraciones opcionales omitidas |
| Nuevas pruebas | 5, incluidas en las 281 |
| Validación de URL | HTTPS normalizado; HTTP remoto, credenciales y parámetros rechazados; dirección válida anterior preservada tras error |
| Guardar/conectar/borrar | Handlers originales, servicios simulados y almacenamiento aislado; sin solicitudes adicionales por presentar el estado |
| Restricciones de laboratorio | Campo de lectura y botones bloqueados preservados |
| Tauri real | URL correcta, estado sincronizado, ausencia del botón superior y del formulario flotante, regreso a los cinco módulos |
| Resoluciones | 1366, 960 y 480 px; sin desbordamiento horizontal |
| Sesión y almacenamiento | Sin cambios antes/después de la navegación |

Las integraciones omitidas no se cuentan como aprobadas. No se repitieron pruebas nativas Rust/Ubuntu porque no se modificó código nativo ni lógica del backend. Se utilizaron únicamente el laboratorio local y sus datos ficticios.

## Capturas y estado final

- [1366 px](captures/configuration-1366.png)
- [960 px](captures/configuration-960.png)
- [480 px](captures/configuration-480.png)

Tauri Dev quedó abierto en **Configuración → Conexión al servidor**. Comando habitual: `npm run desktop:dev`.

Ubuntu, producción Windows, autorizaciones reales, monitoreo, intervalos y DVR permanecen intactos. No se ejecutaron diagnósticos manuales, consultas ISAPI ni push. No se autorizó despliegue.
