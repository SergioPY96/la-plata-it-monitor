# Acceso administrativo dentro de Dispositivos

Fecha: 03/12/2026. Alcance: frontend de desarrollo local, con el laboratorio de autenticación aislado existente. Sin despliegue.

## Resultado

El formulario único de usuario, contraseña y recuperación está en **Dispositivos → Administración → Administración general → Acceso administrativo**. Ya no aparece encima del Centro de monitoreo. Se conserva el diseño y el aviso de datos simulados.

Sin sesión se muestran ingreso y recuperación; las operaciones administrativas continúan bloqueadas por los controles existentes del cliente y del servidor. Con una sesión validada, sea por ingreso o recuperación DPAPI, se ocultan ambos formularios y aparece **Cerrar sesión**. El formulario está fuera de los fieldsets protegidos para que pueda usarse sin autorización administrativa.

El acceso «Autorizar sesión» del Panel abre Dispositivos → Administración y coloca el foco en el usuario; no envía credenciales ni ejecuta diagnósticos. El mecanismo anterior de autorización por equipo y sus mensajes quedan ocultos únicamente en el perfil nuevo. Los textos y controles legacy se conservan para el perfil anterior. Un error al verificar la sesión comunica el bloqueo y notifica a los consumidores de permisos.

La consulta sin login, el refresco de 30 segundos, el canal HTTPS y la validación de permisos del servidor se conservan. No se cambiaron backend, SQL, lógica de sesiones, DPAPI nativo ni recursos de producción.

## Archivos

- `frontend/js/persistent-auth-ui.js`: ubicación, presentación de estados y navegación al formulario; dependencias inyectables para probar la UI sin credenciales reales.
- `frontend/css/persistent-auth.css`: presentación compacta y ocultación de mensajes legacy, limitada a `.auth-lab`.
- `frontend/js/device-views.js` y `inventory-app.js`: textos del nuevo sistema sin referencias a autorización por equipo; comportamiento anterior conservado fuera del laboratorio.
- `desktop/test/persistent-auth-ui.test.js`: cinco pruebas de ubicación, sesión restaurada, ingreso, fallo temporal y navegación.
- `deployment/linux/auth-dev-client-review/` y el hash correspondiente de `backend/scripts/verify-phase11-succession.cjs`: revisión de procedencia local actualizada, sin autorización productiva.

## Pruebas

| Validación | Resultado |
|---|---|
| Suite backend | 541 aprobadas, 0 fallidas, 42 omitidas |
| Suite cliente | 273 aprobadas, 0 fallidas, 4 omitidas |
| Nuevas pruebas UI, incluidas en las 273 | 5 aprobadas |
| Tauri real | Aprobado; `TAURI.json` |
| Resoluciones | 1366, 960 y 480 px; sin desbordamiento horizontal de página |
| Permisos | GET de consulta permitido sin login; PATCH rechazado sin sesión; permiso de escritura validado después del login y retirado después del logout |
| Persistencia | Recarga de Tauri restaura la autorización guardada mediante el host DPAPI existente, oculta formularios y muestra cierre |
| Navegación | Panel → Administración; formulario único, foco correcto, oculto en Panel |

Las 46 omisiones corresponden a integraciones opcionales no habilitadas en estas suites; no se cuentan como aprobadas. No se repitieron pruebas nativas Rust porque no se modificó código nativo. Reinicio físico de Windows y segunda PC siguen pospuestos; una recarga no equivale a esas pruebas.

La primera ejecución completa detectó referencias de procedencia todavía anteriores a la edición. Para la referencia adicional `device-views.js` se reconstruyeron los bytes anteriores y se aceptaron únicamente después de coincidir exactamente con el SHA-256 ya fijado; se conservaron en un snapshot. Se actualizó la revisión local sin modificar las reglas de verificación. La ejecución completa posterior pasó. `CLIENT-SUCCESSION-before.json` conserva la revisión previa a esta tarea.

## Capturas y estado final

- [Ingreso, 1366 px](captures/login-1366.png), [960 px](captures/login-960.png), [480 px](captures/login-480.png).
- [Autenticado, 1366 px](captures/authenticated-1366.png), [960 px](captures/authenticated-960.png), [480 px](captures/authenticated-480.png).

Se dejó Tauri Dev abierto en Administración, sin sesión, para revisar el formulario. Se probaron exclusivamente la cuenta y los datos ficticios del laboratorio. No se ejecutaron diagnósticos manuales ni consultas a DVR reales. Ubuntu, producción Windows, autorizaciones reales, intervalos e incidencias permanecen sin cambios.

Para abrir nuevamente: `npm run desktop:dev`. La cuenta ficticia y operación del laboratorio siguen documentadas en `development/persistent-auth-stage5-20261202/OPERACION.md`.
