# Autenticación administrativa persistente — Integración de módulos

Fecha: 02/12/2026, Paraguay. Alcance exclusivo de desarrollo local.

## Resultado

La aplicación completa se integra en un laboratorio Tauri independiente con visualización sin inicio de sesión administrativo, ingreso administrativo, recuperación automática de sesión, cierre de sesión y recuperación protegida de contraseña. Se reutilizan los módulos existentes de Panel, Sucursales, Directorio técnico, Inventario, Diagnósticos, Administración, Alertas e historial; no se sustituyen por una pantalla demostrativa.

El laboratorio usa HTTPS en `127.0.0.1`, un clúster PostgreSQL temporal propio y datos ficticios: 65 sucursales, tres DVR, doce canales, tres diagnósticos guardados, una incidencia abierta y una resuelta con sus eventos. **No utiliza datos ni autorizaciones de producción.** Los transportes hacia dispositivos están bloqueados y el programador no se inicia.

No se actualizó el cliente instalado. `npm run desktop:dev` conserva su perfil independiente de solo lectura. La integración administrativa se compila como `laplata-auth-full-lab.exe`, identidad `com.laplata.itmonitor.authfull`, fuera de los perfiles habituales. No debe confundirse con una actualización ya aplicada al cliente principal.

## Cambios implementados

| Componente | Integración local |
| --- | --- |
| Panel, Sucursales y Directorio | Consultas de los servicios existentes con sesión de visualización; sin contraseña administrativa. |
| Inventario y diagnósticos guardados | Autorización de lectura validada por el servidor; conserva selección y contexto al iniciar sesión. |
| Alertas e historial | Misma API y reglas existentes; permite consultar incidencias abiertas, resueltas y eventos. |
| Administración | Las escrituras requieren una sesión administrativa vigente verificada por el servidor. La interfaz distingue los permisos de lectura y escritura. |
| Diagnóstico manual | Deshabilitado para visualización y rechazado por el servidor. Se habilita visualmente al autenticar al administrador; no se consultaron DVR reales. |
| Sesión persistente | El host nativo conserva las credenciales renovables con DPAPI; la página no recibe tokens de renovación ni contraseñas persistentes. |
| Operaciones críticas | Solicitan nuevamente contraseña mediante un campo protegido. Prueba breve de autorización vinculada a acción y contenido. |
| Destinos DVR | Nueva función SQL para el actor persistente; convivencia con la función y las sesiones anteriores. |

El frontend recibe un identificador opaco compatible con su controlador actual. Ese identificador **no es una credencial aceptada por el servidor**. El host comprueba la autorización real antes de enviar escrituras y limita el destino a la URL HTTPS del laboratorio. Rechaza acceso a servidores externos, rutas de autenticación administrativa antiguas desde el cliente nuevo y rutas malformadas.

La renovación no exige otra aprobación cada treinta días. El mecanismo anterior conserva sus reglas mientras actúa como respaldo. El lector Dev existente no se reutiliza ni se altera.

## Funciones SQL reales de destinos

`backend/build-target-sql.cjs` deriva el candidato de la migración original `014_dvr_target_onboarding.sql`, cuyo SHA-256 se registra en `TARGET-SOURCE.json`. Las veinte migraciones originales se aplican sin modificarlas a una base temporal vacía.

El candidato añade atribución por `actor_grant_id` en solicitudes y auditoría, con una restricción que exige exactamente un tipo de actor. La función `request_device_target_persistent` comprueba sesión, concesión, cuenta, revisión, servidor, emisor y prueba reciente de contraseña. La prueba se consume dentro de la misma operación SQL; un error revierte su consumo. Conserva validación de sucursal/IP/puerto/transporte, bloqueo asesor, idempotencia, conflictos de destino, revisiones, solicitudes reemplazadas, seis solicitudes por minuto, 64 pendientes y auditoría. Revocar un destino conserva la deshabilitación del equipo y cancelación de su alta pendientes.

La convivencia obligó a corregir una comparación del punto de entrada anterior: `actor_authorization_id IS DISTINCT FROM actor`. Con una nueva fila cuyo actor anterior es NULL, `<>` no habría rechazado correctamente una reutilización cruzada de identificador. La definición anterior se compara automáticamente: se admite exclusivamente esa corrección y se conserva su `search_path` original. No se elimina el mecanismo anterior.

La función nueva tiene dueño sin inicio de sesión ni superusuario, `search_path=pg_catalog,public,pg_temp`, permisos EXECUTE explícitos y validación contra una tabla de vinculación que el runtime no puede editar. Se prueba que una tabla temporal con nombre coincidente no sustituya tablas reales.

El aplicador protegido local conserva sus verificaciones de identidad de base/rol, ámbito, rutas, TLS, conjunto nftables, revisión, caducidad y checksum del estado. Cambia únicamente la validación del actor y su atribución de auditoría. Se prueba con un rol controlador separado que no puede leer credenciales ni modificar la autorización deseada. **La red, TLS hacia DVR y nftables se simulan en este ensayo; no es una validación nativa Linux del guardián.**

La ruta HTTP nueva exige también autoridad de destinos y comprobación de seguridad explícitas antes de invocar SQL. Se prueban su bloqueo y el rechazo de parámetros adicionales. El aplicador vuelve a verificar la autorización: una solicitud cuyo actor fue revocado se rechaza antes de incorporarse al estado permitido.

`target-auth.sql` y `lab-roles.sql` tienen una barrera que los restringe a la base de laboratorio. No son una migración autorizada para producción ni un instalador del servidor.

## Pruebas y evidencias

Los resultados definitivos están en los archivos JSON y logs de esta carpeta:

| Suite | Aprobadas | Fallidas | Omitidas | Evidencia |
| --- | ---: | ---: | ---: | --- |
| Backend existente completo | 541 | 0 | 42 | `REGRESSIONS.json`, `BACKEND.log` |
| Cliente existente completo | 264 | 0 | 4 | `REGRESSIONS.json`, `DESKTOP.log` |
| Rust/Windows existente | 6 | 0 | 0 | `NATIVE.json`, `NATIVE.log` |
| Núcleo de autenticación/DPAPI/HTTPS/PostgreSQL | 34 | 0 | 0 | `AUTH-CORE.json`, `AUTH-CORE.log` |
| Integración completa de módulos y destinos | 9 | 0 | 0 | `RESULTADO.json`, `TESTS.log`, `MODULES.json` |

Las cifras de Node incluyen sus pruebas contenedoras. Las omisiones de las suites existentes son integraciones optativas que requieren infraestructura/variables específicas; no se habilitaron contra producción ni se eliminaron pruebas. Los fallos de procedencia corregidos en la etapa anterior no reaparecieron.

La integración adicional comprueba lecturas reales sobre el esquema 020, rechazo de escrituras y diagnóstico manual para el lector, edición administrativa de inventario simulado, prueba crítica obligatoria, idempotencia concurrente, límites SQL, revocación, atribución de ambos actores, renovación legacy, protección frente a sesiones legacy inventadas y separación de roles SQL. Tauri real recorre las pantallas, consulta diagnósticos e historial, conserva el equipo seleccionado al iniciar sesión y prueba una escritura de laboratorio mediante el host nativo. Después cierra el proceso, vuelve a abrirlo, recupera la sesión, cierra sesión y comprueba que ya no puede escribir. También utiliza el formulario de recuperación con un código ficticio de un solo uso, verifica la invalidación de las sesiones anteriores y vuelve a ingresar con la contraseña nueva, sin almacenarla en el frontend.

`MODULES.json` registra cero solicitudes a dispositivos, ningún inicio del programador y conservación de los conteos de comprobaciones, incidencias, eventos y programaciones. Las pruebas negativas deliberadas de permisos generan mensajes `database_query_failed` del observador existente; no deben interpretarse como interrupciones reales de PostgreSQL.

Capturas de la aplicación de laboratorio: `captures/modules-1366.png`, `modules-960.png` y `modules-480.png`. Muestran datos sintéticos identificados como laboratorio. Los estados parciales y desconocidos se conservan según las reglas existentes, incluidos los DVR deshabilitados; no se reclasifican como normales.

## Archivos principales

- `build-client.cjs`: copia verificable del frontend actual con adaptaciones locales de transporte, autorización e ingreso. `CLIENT-SOURCES.json` registra los hashes de las fuentes de entrada.
- `frontend/js/lab-bridge.js`, `lab-auth-ui.js` y adaptaciones de `inventory-app.js`, `inventory-api.js`, `api.js`, `admin-native.js`: integración con todos los módulos.
- `host.cjs`: bóveda DPAPI, transporte HTTPS y autorización nativa. Reutiliza el núcleo persistente de la etapa 1.
- `tauri/`: identidad y ejecutable independientes; utiliza la política nativa existente, sin cambiar el cliente Dev real.
- `backend/application.js`: composición local de la API original y la autorización nueva, con respaldo legacy.
- `backend/target-auth.sql`, `lab-roles.sql`, `target-controller.cjs`, `target-policy.cjs`: SQL y aplicador del laboratorio; los registros de procedencia documentan los cambios.
- `test/full-case.cjs`, `standalone.test.cjs`, `run-lab.cjs`, `regressions.cjs`, `native.cjs`: ensayos reproducibles.

El código habitual del backend, las migraciones originales, el frontend principal, las configuraciones del Tauri instalado y las autorizaciones reales permanecen intactos. `REGRESSIONS.json` conserva hashes de los componentes anteriores.

## Pendientes y riesgos antes de un despliegue

1. **Ubuntu/PostgreSQL 16:** los ensayos nuevos usan Windows, Node 22.17.1 y PostgreSQL 18.3 locales. Falta validar Ubuntu 24.04/Node 24/PostgreSQL 16, los roles protegidos instalados, el guardián y el aplicador Linux nativo en aislamiento. No se suplió esa evidencia utilizando la base de producción.
2. **Reinicio de Windows:** cerrar y reabrir el proceso Tauri, DPAPI real y reinicio de PostgreSQL están probados. Falta reiniciar físicamente Windows con una sesión renovable ficticia persistida y comprobar también el arranque sin red. No equivalen a la prueba de cerrar una ventana.
3. **Segunda computadora:** el núcleo prueba identificadores de instalación independientes, pero falta instalar en otra PC real con su usuario Windows, confianza HTTPS y permisos de red. No se deben trasladar archivos DPAPI.
4. **Distribución:** el host se lanza con rutas y variables controladas por el ensayo. Falta empaquetado y atestación de ejecutable/host/configuración para producción; no distribuir este lanzador como instalador definitivo.
5. **Migración y reversión:** preparar una migración aditiva revisada para `monitor_auth` y atribución de destinos, sus roles y la actualización protegida. Conservar las filas nuevas al volver al backend anterior. Verificar respaldo/restauración sin reactivar concesiones revocadas o credenciales de recuperación consumidas.
6. **Aprovisionamiento y recuperación:** definir custodia externa, revocación y rotación de claves/códigos, habilitación inicial del administrador y mantenimiento acotado de sesiones/auditoría. No se añadió administración de usuarios a la interfaz.
7. **Ingreso de lectores:** el laboratorio confía únicamente en su conexión loopback. La política real de admisión de equipos lectores debe quedar explícita en el servidor y su configuración protegida; visualizar sin contraseña administrativa no significa publicar datos a cualquier equipo.
8. DPAPI protege archivos bajo el usuario Windows, pero no neutraliza una sesión Windows comprometida. Revocación en servidor, cierre de sesión y nueva contraseña para operaciones críticas siguen siendo necesarios.
9. Durante la convivencia, recuperar la contraseña nueva no revoca automáticamente concesiones del mecanismo anterior, que tiene una autoridad independiente. Una recuperación por compromiso de una PC debe incluir la revocación explícita de sus autorizaciones legacy mediante el procedimiento existente. No se realizó ninguna revocación real en esta etapa.

**Estado de despliegue: no aprobado para producción.** La integración está disponible y probada localmente; los puntos anteriores delimitan la validación restante. No hubo conexión SSH, cambios en Ubuntu, bases productivas, DVR, intervalos, incidencias ni monitoreo. No se modificaron el ejecutable ni el acceso directo de Windows y no hubo push.

## Reproducción local

Desde `C:\Proyectos\la-plata-it-monitor`:

```powershell
node development/persistent-auth-stage3-20261202/backend/build-target-sql.cjs
node development/persistent-auth-stage3-20261202/build-controller.cjs
node development/persistent-auth-stage3-20261202/build-client.cjs
cargo build --offline --locked --manifest-path development/persistent-auth-stage3-20261202/tauri/Cargo.toml --target-dir desktop/src-tauri/target
node development/persistent-auth-stage3-20261202/test/run-lab.cjs
```

Requiere PostgreSQL 18, OpenSSL y el adaptador DPAPI local de la etapa 1 indicados en el orquestador. Este crea y verifica su propio clúster, abre/cierra Tauri y detiene el clúster al terminar. No solicita contraseñas reales. Para repetir el núcleo anterior, establecer `AUTH_LAB_CORE=1` únicamente durante la ejecución del orquestador; sus resultados se guardan por separado. Los directorios temporales se conservan para inspección y no se fuerza su eliminación.
