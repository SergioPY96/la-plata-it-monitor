# Pie de página al final del área principal

Fecha: 03/12/2026. Solo desarrollo local.

## Cambio

El contenedor principal del diseño de desarrollo usa una columna flex con altura mínima igual a la ventana. El pie tiene margen superior automático y separación interna superior de 24 px. Los hijos no se comprimen para acomodar contenido largo.

Con poco contenido, el pie queda en la parte inferior del área principal. Con tablas o formularios largos, permanece en el flujo normal después de ellos. No se utiliza posición fija ni absoluta y no hay superposición. Se mantienen el texto, los márgenes inferiores y el diseño adaptable.

Archivo visual modificado: `frontend/css/workspace-layout.css`. Reglas limitadas al perfil `.auth-lab.workspace-layout`. La revisión local de procedencia y su hash se actualizan para ese cambio; se conserva la revisión previa en `CLIENT-SUCCESSION-before.json`. No se cambiaron handlers, navegación, backend, permisos ni almacenamiento.

## Validación

- **Tauri real:** 36 comprobaciones geométricas aprobadas; `TAURI.json` conserva sus medidas.
- Módulos: Panel general, Sucursales, Directorio técnico, Inventario DVR, Alertas y Configuración; también Diagnósticos y Administración.
- Caso adicional: formulario largo de detección, abierto sin enviarlo ni consultar un DVR.
- Ventanas: 1366×900, 960×900, 480×900 y 480×600.
- Verificado: pie estático, separación de 24 px, posición al final del principal, ausencia de superposición y de desbordamiento horizontal de página.
- Sesión y URL conservadas durante el recorrido; ningún diagnóstico manual ni cambio de datos.
- **Suite del cliente:** 281 aprobadas, 0 fallidas, 4 integraciones opcionales omitidas. Estas omisiones no se cuentan como aprobaciones.
- Procedencia verificada. No se repitieron suites backend ni pruebas nativas, porque el cambio es exclusivamente CSS y esos componentes no se modificaron.

## Capturas

| Contenido | 1366 px | 960 px | 480 px |
|---|---|---|---|
| Pantalla corta, Configuración | [Ver](captures/workspace-settings-1366.png) | [Ver](captures/workspace-settings-960.png) | [Ver](captures/workspace-settings-480.png) |
| Tabla larga, Directorio técnico | [Ver](captures/technical-directory-tab-1366.png) | [Ver](captures/technical-directory-tab-960.png) | [Ver](captures/technical-directory-tab-480.png) |

Tauri Dev queda abierto en Configuración para observar el pie al fondo de una pantalla corta. Puede revisarse con `npm run desktop:dev`.

Producción Windows, Ubuntu, PostgreSQL operativo, autorizaciones reales, intervalos, incidencias y DVR permanecen intactos. No se realizó despliegue ni push.
