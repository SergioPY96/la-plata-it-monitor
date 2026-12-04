# Interfaz con menú lateral y Administración en tarjetas

Fecha: 03/12/2026. Implementación exclusivamente en el laboratorio local de `npm run desktop:dev`.

## Resultado

Se tomó la imagen como referencia de distribución y colores, conservando los componentes existentes:

- La ventana usa todo el ancho disponible. Se eliminó el contenedor centrado del nuevo perfil.
- Menú lateral izquierdo con Panel general, Sucursales, Directorio técnico, Dispositivos y Alertas. Conserva los mismos enlaces, listeners y contadores. «Configuración» abre la configuración de servidor existente; no crea un módulo administrativo nuevo.
- Barra superior con conexión, avisos, servidor y acceso al estado de sesión. Su botón abre Administración y coloca el foco en el control correspondiente.
- Administración en tarjetas: sesión, acciones rápidas, detección, registro y configuración de monitoreo. La configuración específica del DVR seleccionado permanece disponible debajo.
- Los botones y formularios originales se trasladan; no se clonan ni se sustituyen por operaciones nuevas. Detectar y Registrar abren sus formularios existentes; las consultas o escrituras requieren las acciones y permisos anteriores.
- Cuando existe sesión validada se muestra «Sesión administrativa activa» y «Cerrar sesión». No aparecen usuario, contraseña ni recuperación. Sin sesión se muestra el formulario y los controles protegidos continúan bloqueados.
- No se inventan nombres de cuenta, vigencias o listas de permisos a partir de la imagen. La barra muestra solamente si existe sesión verificada o consulta.
- En 960 px las tarjetas pasan a una columna. En 480 px el menú se reduce a iconos con etiquetas accesibles y títulos; las tarjetas y formularios se apilan. Se limita el desplegable del servidor al ancho disponible.

## Aislamiento

El montaje nuevo se ejecuta únicamente cuando la política nativa inmutable identifica el laboratorio de autenticación. Los estilos requieren simultáneamente `.auth-lab.workspace-layout`. No se alteró la política ni el host nativo de autenticación. No se modificaron servicios, permisos SQL, credenciales, autorizaciones reales, DPAPI de producción ni el cliente instalado.

Mover controles no cambia sus propiedades `disabled`, sus fieldsets ni sus validaciones. El formulario de acceso permanece fuera del fieldset protegido. La sesión superior refleja el estado validado existente; no concede permisos. Consultar configuración no aplica cambios.

## Archivos principales

- `frontend/js/workspace-layout.js`: montaje visual, reutilización de navegación/controles y tarjetas.
- `frontend/css/workspace-layout.css`: ancho completo, menú lateral, barra superior y adaptación responsive.
- `frontend/js/app.js`: montaje exclusivo del perfil local nuevo.
- `frontend/index.html`: enlace a la nueva hoja de estilos, cuyos selectores están aislados.
- `frontend/js/persistent-auth-ui.js`: expone en el DOM únicamente el booleano de sesión ya validada, para presentar el encabezado.
- `desktop/test/workspace-layout.test.js`: tres regresiones de conservación de nodos, permisos, navegación y configuración.
- Revisión local de procedencia y su hash: actualizados sin aprobar despliegue. Se conserva la revisión previa en `CLIENT-SUCCESSION-before.json`.

## Validaciones

| Prueba | Resultado |
|---|---|
| Backend completo | 541 aprobadas, 0 fallidas, 42 integraciones opcionales omitidas |
| Cliente completo | 276 aprobadas, 0 fallidas, 4 integraciones opcionales omitidas |
| Nuevas regresiones visuales | 3 aprobadas, incluidas en las 276 |
| Tauri real | Menú lateral y cinco módulos; ingreso, restauración DPAPI al recargar, cierre de sesión y rechazo de escritura sin sesión |
| Detección y registro | Formularios originales abiertos mediante sus botones, sin enviarlos ni ejecutar diagnósticos |
| Datos guardados | Comprobaciones del DVR ficticio 1 idénticas antes y después de navegar |
| Resoluciones | 1366, 960 y 480 px; sin desbordamiento horizontal de la página |
| Errores JavaScript | Ninguno durante el ensayo final |

Los resultados detallados están en `REGRESSIONS.json`, logs y `TAURI.json`. Las omisiones no se cuentan como aprobaciones. No se repitieron pruebas de Rust/Ubuntu porque esta tarea no modifica código nativo ni backend. El laboratorio conserva su PostgreSQL local y sus DVR simulados; no se contactó Ubuntu ni ningún DVR real. La restauración comprobada mediante recarga de Tauri no reemplaza el ensayo físico pendiente de reiniciar Windows o usar una segunda PC.

## Capturas

| Vista | 1366 px | 960 px | 480 px |
|---|---|---|---|
| Sin sesión | [Ver](captures/login-1366.png) | [Ver](captures/login-960.png) | [Ver](captures/login-480.png) |
| Sesión activa, login oculto | [Ver](captures/authenticated-1366.png) | [Ver](captures/authenticated-960.png) | [Ver](captures/authenticated-480.png) |
| Formularios originales abiertos | [Ver](captures/forms-1366.png) | [Ver](captures/forms-960.png) | [Ver](captures/forms-480.png) |

Se deja Tauri Dev abierto en **Dispositivos → Administración**, con la sesión ficticia activa y el formulario de login oculto. Puede revisarse con el comando habitual `npm run desktop:dev`. El servidor sigue siendo el laboratorio HTTPS loopback y no el servidor operativo.

## Producción y reversión

No se compiló ni reemplazó el cliente de producción, ni se modificó su acceso directo. No se cambió Ubuntu, PostgreSQL operativo, monitoreo, intervalos, incidencias ni configuraciones de DVR. No se realizaron consultas ISAPI ni push. Esta entrega no autoriza despliegue.

La modificación es de presentación local: para revertir se conservan la configuración y el cliente instalado anteriores. El mecanismo lector de desarrollo anterior continúa disponible mediante `npm --prefix desktop run dev:reader`, cerrando antes la otra ejecución que ocupa 1430. No se deben copiar perfiles ni archivos DPAPI entre identidades.
