# Administración sin tarjetas informativas vacías

Cambio local del 03/12/2026.

Se ocultan las tarjetas de Detectar equipo y Registrar dispositivo cuando no contienen un formulario abierto. Al usar los botones originales, aparece el formulario correspondiente; al cancelar vuelve a desaparecer su tarjeta. `display:none` elimina también el espacio de la fila vacía. No se cambiaron controles, listeners, permisos ni lógica.

Archivo visual: `frontend/css/workspace-layout.css`, con alcance exclusivo `.auth-lab.workspace-layout`. Revisión local de procedencia actualizada, sin autorización de despliegue; revisión previa conservada.

Validación Tauri real a 1366, 960 y 480 px: ambas tarjetas ocultas inicialmente, sin fila vacía; detección y registro abren y cierran correctamente; sin enviar formularios ni ejecutar diagnósticos. Sin errores JavaScript ni desbordamiento horizontal.

Suite del cliente: 281 aprobadas, 0 fallidas y 4 integraciones opcionales omitidas; resultados en `REGRESSIONS.json`. Procedencia verificada. No se repiten pruebas backend o nativas por tratarse exclusivamente de una regla CSS.

[Captura 1366 px](captures/administration-1366.png) · [960 px](captures/administration-960.png) · [480 px](captures/administration-480.png).

Tauri Dev quedó abierto en Dispositivos → Administración. Producción, Ubuntu, autorizaciones reales y monitoreo sin cambios. No se realizó despliegue ni push.
