# Autenticación persistente — etapa 2 local

02/12/2026. **Se resolvieron los 12 fallos de regresión y se probó ingreso, recuperación automática, cierre de sesión y recuperación de contraseña en Tauri real de laboratorio. No se instaló ni habilitó el mecanismo nuevo en producción.**

## Resultado de pruebas

| Suite | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| Backend completo existente | **541** | **0** | 42 |
| Cliente existente | **264** | **0** | 4 |
| Circuito aislado de autenticación, SQL, DPAPI y Tauri | **37** | **0** | **0** |

La última suite contiene 36 casos y su prueba contenedora. Un caso realiza el recorrido completo por varias aperturas de Tauri; no se presentan las 37 como pruebas visuales diferentes. Los casos omitidos de las suites existentes siguen condicionados a sus entornos de integración. No se deshabilitaron pruebas ni se habilitaron integraciones contra producción para conseguir estos resultados.

Entorno real de laboratorio: Windows, Node.js 22.17.1, PostgreSQL 18.3 temporal, WebView2/Tauri y DPAPI CurrentUser. TLS valida la cadena con un certificado exclusivo del laboratorio, su huella y la identidad `127.0.0.1`. No se instaló una CA en Windows ni se desactivó verificación de certificados.

## Causas y corrección de los 12 fallos

### Nueve resultados de procedencia

El verificador comparaba fuentes visuales modificadas en etapas locales posteriores con registros anteriores. Las discrepancias afectaban HTML, CSS y presentación de comprobaciones horarias; las revisiones previas del lector también esperaban versiones anteriores de inventario/diagnósticos. No eran errores de la nueva autenticación, que no estaba montada en el backend habitual.

Se preparó `deployment/linux/auth-stage2-client-review/CLIENT-SUCCESSION.json`, fijado por su SHA-256 desde `verify-phase11-succession.cjs`. Conserva los registros históricos intactos, los hashes anteriores, copias anteriores disponibles y los hashes actuales exactos. Todos los indicadores de aprobación de despliegue permanecen falsos.

La corrección evita un defecto de representación del registro anterior: tenía rutas mutables de frontend clasificadas como predecesores, aunque esas mismas rutas ya debían contener los bytes actuales. Los documentos históricos se conservan como predecesores; las fuentes actuales se comprueban por separado. No se fabricaron snapshots de versiones antiguas no disponibles.

Las pruebas existentes de rechazo de alteraciones en fuentes, dependencias, snapshots y registros continuaron pasando sin modificarlas. Se verificó también la cadena del código de runtime, que no necesitó cambios.

### Tres resultados de empaquetado

El constructor Linux 6.5.5 copiaba auditorías, capturas y experimentos acumulados junto con las herramientas. El diagnóstico obtuvo **5351 archivos**, por encima del límite de **5000** que mantiene `deployment/linux/lib.cjs`. Los tres fallos eran dos subcasos y su contenedor.

Se cambió `backend/scripts/build-linux.cjs` para utilizar áreas explícitas de herramientas conocidas, excluyendo los directorios operativos y experimentales. Se conservan las plantillas, herramientas PostgreSQL y los perfiles de despliegue previstos por ese constructor. **No se aumentó el límite de 5000, ni se omitió el control de integridad.**

Los tests de paquetes offline, planificación sin efectos, secretos, archivos extra, traversal, manipulación de hashes y aprobación falsa volvieron a pasar. Los casos que antes no llegaban a ejecutarse tras fallar una preparación explican parte del aumento de pruebas aprobadas.

`PROVENANCE-RESOLUTION.json` enumera los 12 resultados anteriores y su grupo causal. `baseline/` conserva los dos verificadores/constructores antes de esta intervención. Los seis archivos visuales revisados permanecen iguales a su captura inicial.

## Integración Tauri implementada

Se creó un cliente de laboratorio con identidad **`com.laplata.itmonitor.authlab`**, ejecutable `laplata-auth-tauri-lab.exe` y recursos propios. No modifica el ejecutable, el perfil, los comandos IPC o el acceso directo del cliente habitual. El mecanismo administrativo anterior y el lector Dev siguen funcionando con sus archivos originales.

El laboratorio incorpora:

- Panel de información guardada, sin ingreso administrativo, mediante autorización lectora automática del servidor local.
- Formulario de usuario/contraseña; no hay autorregistro ni módulo de gestión de usuarios.
- Recuperación automática del grant DPAPI al abrir la ventana.
- Validación/renovación administrativa automática y actualización lectora cada 30 segundos, sin usar esa renovación para ejecutar acciones de monitoreo.
- Cierre de sesión manual, diferenciando revocación confirmada del bloqueo local pendiente de conexión.
- Recuperación mediante código de un solo uso y nueva contraseña, seguida de un ingreso nuevo.
- Botón de comprobación administrativa que modifica **solo una fila simulada del laboratorio**, nunca un dispositivo real.

El frontend solo invoca acciones explícitas. No puede enviar rutas HTTP arbitrarias, ejecutar comandos del mecanismo anterior ni recuperar tokens persistentes mediante IPC. Se ensayó el rechazo de una acción de proxy arbitrario.

Las credenciales renovables permanecen en un host nativo compañero y en el almacén DPAPI aislado de la etapa 1. El renderer no recibe ni guarda refresh tokens, claves o credenciales de lectura. Los campos de contraseña y recuperación se vacían al enviar la solicitud. El resultado de `status` expone únicamente el estado de autenticación.

El compañero es **de laboratorio** y requiere un archivo de configuración explícito generado dentro del directorio temporal aislado. Solo admite HTTPS loopback, comprueba la CA pública y el binario DPAPI por SHA-256 y usa un perfil `lab-<UUID>`. No permite configurar por accidente Ubuntu ni lee perfiles antiguos.

La sesión lectora se reutiliza durante su vigencia, en lugar de emitir un token nuevo en cada actualización de pantalla. El test comprueba que varias actualizaciones generan una sola sesión lectora dentro de esa ventana.

## Cerrar y reabrir: comprobación realizada

El ensayo automatizado abrió Tauri real y realizó esta secuencia:

1. Consultó datos guardados por HTTPS sin ingresar credenciales administrativas.
2. Ingresó con la cuenta ficticia del laboratorio y verificó que el campo de contraseña quedara vacío.
3. Ejecutó una operación sintética autorizada que pasó además por una función SQL protegida.
4. Cerró el proceso de la aplicación y abrió otro, conservando el perfil DPAPI.
5. Confirmó que el proceso nuevo recuperó la sesión automáticamente, sin mostrar el formulario de ingreso.
6. Comprobó que IPC y `localStorage` no expusieran el refresh token.
7. Cerró sesión, volvió a abrir y confirmó que no se recuperaba administración. La visualización seguía disponible.
8. Restableció la contraseña con un código protegido, ingresó con la nueva contraseña y volvió a cerrar sesión.

Las capturas finales están en `captures/`:

- `01-visualizacion.png`.
- `02-sesion-recuperada.png`.
- `03-recuperacion.png`.

**No se reinició Windows ni se utilizó una segunda PC física.** Sí hubo procesos Tauri y nativos separados, además de los ensayos previos de dos IDs/perfiles independientes. No se presenta una simulación como prueba física entre computadoras.

## Permisos SQL comprobados

`permissions.sql` se aplicó exclusivamente en `laplata_auth_lab`, dentro de un clúster PostgreSQL temporal de puerto distinto de 5432. Se crearon tres roles aislados:

| Rol | Permisos probados |
|---|---|
| `authlab_reader` | SELECT sobre la vista de datos guardados. Sin acceso a hashes de contraseña, escritura de equipos o ejecución del escritor. |
| `authlab_runtime` | Operaciones necesarias en las tablas nuevas de autenticación. Sin UPDATE directo sobre equipos; solo puede invocar una función que exige sesión administrativa válida. |
| `authlab_owner` | Propietario técnico de esa función, **NOLOGIN**, sin membresía concedida al lector/backend. |

La función `SECURITY DEFINER` fija su `search_path` a `pg_catalog` y utiliza nombres calificados. Verifica el token administrativo, caducidad, grant no revocado, cuenta habilitada y revisión coincidente antes de escribir. Bloquea las filas de autorización y la escritura forma parte de la misma transacción.

Una primera ejecución detectó permisos insuficientes para los bloqueos `FOR SHARE`: PostgreSQL requiere UPDATE sobre al menos una columna de cada tabla bloqueada. Se concedieron esos permisos de columna al **propietario NOLOGIN**, manteniendo al lector sin escritura y al backend sin UPDATE directo sobre equipos. No se reemplazaron los roles por superusuarios ni se quitaron los bloqueos.

Los tests llamaron directamente a la función, sin pasar por Express, y confirmaron:

- Un token lector es rechazado.
- El rol lector no puede ejecutar el escritor aunque conozca un token administrativo válido.
- Una sesión administrativa válida permite la operación sintética.
- La misma sesión queda rechazada tras su revocación.

El conjunto también conserva las pruebas de fallas SQL, reinicio real del PostgreSQL temporal y rechazo de escrituras mientras la base está indisponible. Se valida el rol y directorio de laboratorio antes de preparar sus datos.

## Archivos cambiados

Código existente:

- `backend/scripts/verify-phase11-succession.cjs`: sucesión local exacta del cliente.
- `backend/scripts/build-linux.cjs`: exclusión de auditorías del paquete legado mediante áreas explícitas.
- `development/persistent-auth-20261202/test/integration.test.js`: hook de laboratorio que solo se ejecuta con `AUTH_LAB_TAURI=1`.

Código nuevo:

- `development/persistent-auth-stage2-20261202/tauri/`: ventana e IPC aislados.
- `frontend/` dentro de esa carpeta: ingreso, auto login, salida y recuperación.
- `host.cjs`: controlador nativo compañero, transporte HTTPS limitado y renovación de sesiones.
- `permissions.sql`: roles y operación protegida de prueba.
- `test/`: orquestación de PostgreSQL/HTTPS y automatización de Tauri.
- `deployment/linux/auth-stage2-client-review/`: registro nuevo y evidencias de procedencia local, excluidos de despliegues operativos.

No se montaron las rutas nuevas en `backend/src/app.js`, ni se tocó el lector de producción/Dev, sus claves o los archivos DPAPI de la instalación habitual.

## Pendientes antes de desplegar

1. Integrar estos componentes con todos los módulos del cliente habitual mediante una transición explícita, conservando el mecanismo anterior hasta validar la cobertura. La interfaz demostrada en esta etapa es la ventana aislada de laboratorio, no el cliente instalado.
2. Adaptar y probar las funciones reales de destinos, especialmente `request_device_target`, que todavía esperan el contrato anterior `lpsession_`. La función demostrativa SQL no sustituye esa migración. Integrar también la autenticación reciente en los escritores críticos reales.
3. Preparar la migración aditiva y los permisos de producción mediante el procedimiento protegido; verificar esquema, guardianes e integridad. No se creó ni aplicó una migración de producción durante esta etapa.
4. Validar en Ubuntu/Node 24/PostgreSQL 16 aislado: esta etapa utilizó PostgreSQL 18.3 en Windows. Revisar costo de hashing, conexiones y retención de sesiones/auditoría.
5. Preparar aprovisionamiento inicial y recuperación operativa sin gestión de usuarios en pantalla; custodiar códigos y clave de envoltura, probar su rotación y evitar reactivar sesiones al restaurar respaldos antiguos.
6. Empaquetar y proteger el compañero nativo y sus recursos. Las rutas y variables de laboratorio no constituyen un mecanismo de distribución seguro para producción.
7. Probar un reinicio real de Windows y otra PC/perfil autorizado, con confianza HTTPS y permisos de red propios. No copiar DPAPI de una instalación a otra.

**No hay autorización ni declaración de preparación final para instalar en producción.** Se corrigieron los bloqueos locales reportados y se probó el flujo Tauri solicitado; los pendientes anteriores delimitan la siguiente etapa.

## Estado final y reproducción

El servidor HTTPS, las ventanas Tauri, el compañero y el clúster PostgreSQL temporales quedaron detenidos. No se mantiene ningún trabajador o monitor nuevo. Los directorios temporales se conservan para inspección; no se forzó su eliminación. Las claves/códigos utilizados son exclusivamente ficticios de laboratorio.

`REGRESSIONS.json` registra los hashes intactos del mecanismo anterior y las configuraciones principales. `RESULTADO.json`, `TESTS.log`, `PROVENANCE-RESOLUTION.json`, las capturas y el manifiesto final conservan evidencia reproducible.

Desde la raíz del proyecto:

```powershell
cargo build --offline --locked --manifest-path development/persistent-auth-stage2-20261202/tauri/Cargo.toml --target-dir desktop/src-tauri/target
node development/persistent-auth-stage2-20261202/test/run-lab.cjs
```

El ejecutable de laboratorio tiene un nombre diferente; no reemplaza el ejecutable principal aunque reutilice cachés de compilación. El comando abre y cierra ventanas de pruebas automáticamente y requiere el adaptador DPAPI compilado de la etapa 1, PostgreSQL 18 y OpenSSL locales. No usa SSH ni configura un servidor remoto.
