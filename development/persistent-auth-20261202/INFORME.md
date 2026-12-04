# Autenticación administrativa persistente — implementación local, etapa 1

02/12/2026. Estado: **núcleo funcional implementado y probado en aislamiento; no habilitado en Tauri habitual ni apto todavía para desplegar**.

Se comenzó la implementación por etapas aprobada. Todos los archivos nuevos están en `development/persistent-auth-20261202/`. No se modificó `backend/src/app.js`, el middleware administrativo actual, el lector Dev, los comandos nativos existentes, configuraciones Tauri, paquetes raíz ni los accesos directos. No hubo SSH ni consultas a Ubuntu o DVR. Los intervalos y el monitoreo de producción permanecen fuera de esta intervención.

## Funcionalidad implementada

### Backend de laboratorio

- Cuenta administrativa con usuario y hash de contraseña. No hay registro público, listado de usuarios ni módulo de administración de cuentas. El alta inicial se realiza únicamente mediante la preparación explícita del laboratorio; el procedimiento privilegiado de aprovisionamiento real sigue pendiente.
- Sesiones administrativas de 15 minutos y sesiones lectoras de 5 minutos, con tokens diferentes y comprobación SQL en cada uso.
- Grants administrativos persistentes, revocables y sin vencimiento periódico de 30 días. Se probó renovar uno con antigüedad sintética de 180 días.
- Credencial renovable distinta por instalación. Ingresar en otra instalación no requiere el grant o los archivos DPAPI de la anterior.
- Rotación en transacción SQL, con identificador de operación persistido y confirmación posterior. Reintentar la misma operación devuelve la misma respuesta, evitando perder acceso ante una respuesta interrumpida.
- Respuesta pendiente de renovación cifrada con AES-256-GCM. Un hash solo no permitiría reconstruir la credencial nueva tras un corte. La clave de envoltura es independiente, permanece en el host del laboratorio y no se entrega al frontend.
- Detección de reutilización de una credencial anterior en una operación distinta: revoca el grant y sus sesiones. La prueba verifica que esa revocación se conserva aunque la respuesta sea un rechazo.
- Cierre de sesión; bloqueo local duradero cuando Ubuntu no pueda confirmar la revocación. El modelo no restaura administración antes de completar ese cierre pendiente.
- Recuperación con código aleatorio de un solo uso, almacenado como hash. Cambia la contraseña, aumenta la revisión de la cuenta, revoca las instalaciones anteriores y exige nuevo ingreso. No inicia sesión automáticamente.
- Prueba de autenticación reciente vinculada a acción y hash de parámetros, de cinco minutos y un solo uso. **No está integrada aún con los escritores reales de intervalos o destinos.** Esos escritores deberán calcular el hash del contenido normalizado y consumir la prueba junto con su propia operación protegida.
- Limitación persistente de intentos por origen y cuenta. El cálculo de contraseñas admite una operación simultánea por proceso y rechaza exceso; no se crea una cola ilimitada de hashing.

`backend/schema.sql` es un esquema aditivo del laboratorio `monitor_auth`; **no se añadió a `database/migrations` ni se aplicó sobre el esquema 020 de producción**. No altera inventario, credenciales DVR, incidencias, resultados ni las tablas de autorizaciones antiguas.

Se utiliza scrypt asíncrono de Node, con `N=131072`, `r=8`, `p=1`, salt aleatorio y hash de 32 bytes. Es la alternativa recomendada por OWASP cuando Argon2id no está disponible. Se eligió para esta etapa sin añadir dependencias nativas al backend existente. Argon2id continúa siendo la opción preferente a evaluar antes de fijar el algoritmo definitivo y su presupuesto en Ubuntu. No se emplea SHA-256 para almacenar contraseñas; se usa para tokens de alta entropía y huellas técnicas.

Referencia: [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

### Visualización sin ingreso administrativo

El router de laboratorio permite emitir una sesión de visualización automáticamente desde un origen de red aprobado por la política del servidor. No exige contraseña, un alta manual periódica ni el token administrativo antiguo.

La sesión lectora solo permite una lista de GET sobre datos guardados. No habilita escrituras, diagnósticos o elevación administrativa. Se exige TLS real en el socket, se rechazan cabeceras de proxy y se comprueba el origen y la política de ingreso también al consultar datos protegidos.

`trustedClient` es una dependencia obligatoria del servidor y falla cerrado si no se proporciona. En el laboratorio acepta exclusivamente loopback. **No se abrirá una subred corporativa por defecto:** la integración real debe reutilizar las políticas protegidas vigentes. Configurar la URL no concede acceso a una PC ajena a esas políticas.

Se ensaya además un contexto que solo permite lectura: rechaza tanto el ingreso administrativo con contraseña correcta como escrituras con un token administrativo obtenido en otro contexto. No se utiliza una bandera de interfaz para decidir permisos del servidor.

### DPAPI y recuperación local

Se compiló un adaptador Windows aislado en Rust. Guarda únicamente el estado renovable con DPAPI CurrentUser y ACL limitada al usuario/SYSTEM; rechaza campos adicionales como `password`.

Ruta de pruebas: `%LOCALAPPDATA%\LaPlataMonitorLabs\persistent-auth-20261202\lab-<UUID>\`. No lee ni copia perfiles, `admin-key.dpapi`, autorizaciones o credenciales de producción o Dev. Solo acepta servidores HTTPS loopback y perfiles de laboratorio.

El reemplazo del archivo es atómico mediante `MoveFileExW`, conservando el archivo anterior hasta el cambio y solicitando escritura persistente. Un bloqueo exclusivo de archivo impide accesos concurrentes; Windows lo libera al finalizar el proceso. Se rechazan rutas con puntos de reanálisis. La limpieza elimina el archivo actual y su temporal dentro del perfil aislado.

`client/persistent-session.js` es el **modelo del host de pruebas**, no código para el renderer. Coordina login, persistencia antes de confirmar rotación, reintento tras reinicio, renovación de sesiones vencidas y cierre de sesión sin conexión. El adaptador nativo devuelve el estado al host Node del laboratorio por una tubería; no se registran sus valores ni se entregan a la interfaz Windows existente.

**No se debe importar ese modelo en el WebView:** el controlador definitivo debe quedar dentro de Tauri/Rust y exponer únicamente operaciones limitadas o resultados sanitizados. Esta integración constituye la siguiente etapa.

## Pruebas realizadas

Entorno: Windows, Node.js 22.17.1, PostgreSQL 18.3 temporal, HTTPS loopback con CA explícita en el cliente de pruebas y validación de certificado activa. No se añadió un certificado al almacén de confianza de Windows.

### Nuevo circuito aislado

**34 pruebas aprobadas, 0 fallidas y 0 omitidas**, incluyendo 33 casos y su prueba contenedora. Evidencia: `TESTS.log`, `RESULTADO.json`, `CARGO.log`.

Casos principales:

| Caso | Resultado |
|---|---|
| Visualización sin ingreso y rechazo de escritura | Aprobado |
| Contraseña correcta, incorrecta y cuenta inexistente | Aprobado; rechazo genérico |
| Certificado no confiable y origen no permitido | Rechazados |
| Contexto lector con credenciales administrativas válidas | No puede elevar ni escribir |
| Persistencia DPAPI y nueva instancia del controlador | Recupera acceso sin contraseña |
| Token renovable y contraseña en archivo local | No aparecen en texto plano; persistir contraseña está prohibido |
| Cifrado DPAPI alterado | Rechazado |
| Proceso terminado antes del reemplazo del archivo | Conserva el estado anterior íntegro |
| Respuesta de renovación o ACK perdidos | Recuperación idempotente tras nueva instancia |
| Respuesta recuperada cuya sesión corta ya venció | Completa el estado pendiente y obtiene automáticamente otra sesión |
| Reutilización de refresh en una operación distinta | Revoca esa instalación |
| Dos reintentos concurrentes de una rotación | Mismo sucesor, sin duplicación de credenciales |
| ACK antiguo durante una rotación posterior | Rechazado; no borra el estado nuevo |
| Cierre de sesión y cierre sin conexión | Bloqueo local, revocación inmediata o pendiente explícita |
| Segundo ID de instalación y revocación del primero | Independientes |
| Recuperación por código | Un solo uso, revoca sesiones y requiere ingreso nuevo |
| Prueba de operación crítica | Contraseña, contenido y acción coincidentes; no reutilizable |
| SQL inaccesible | No concede administración ni ejecuta la operación sintética |
| Reinicio real del PostgreSQL temporal | Rechaza escrituras durante la caída y conserva sesiones al regresar |

Las operaciones de escritura que se usan para comprobar permisos son contadores sintéticos del servidor de laboratorio. **No ejecutan diagnósticos ni cambios del monitor real.**

El controlador se reconstruye y el ejecutable DPAPI se inicia en procesos separados durante los ensayos. Esto demuestra persistencia entre procesos, pero **no se reinició Windows ni se utilizó una segunda PC física**. Tampoco se ensayó el nuevo flujo en un WebView Tauri real todavía.

Durante el ensayo se corrigieron defectos reales del prototipo: normalización del prefijo `/api` en la lista de lectura, ACK anterior que podía interferir con otra rotación y recuperación de una respuesta cuya sesión ya había vencido. El arnés de reinicio de PostgreSQL también se corrigió para conservar explícitamente su puerto temporal, sin recurrir al puerto 5432 por defecto.

### Regresión del proyecto existente

| Suite | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| Cliente Windows | 264 | 0 | 4 |
| Backend completo | 525 | 12 | 42 |

Los cuatro casos omitidos del cliente son integraciones opcionales Edge/PostgreSQL/reemplazo, no habilitadas por ese comando. Las 42 omisiones backend corresponden a los casos condicionados de la suite; no se presentan como aprobados. Los detalles permanecen en `BACKEND.log` y `DESKTOP.log`.

**La suite backend completa no está aprobada y bloquea un despliegue.** Los 12 resultados fallidos pertenecen a procedencia y empaquetado; incluyen dos subpruebas y su contenedor. `REGRESSION-ISSUES.json` identifica cada resultado y compara hashes.

Se comprobaron discrepancias concretas entre revisiones históricas y los bytes actuales de `frontend/index.html`, `frontend/css/clock.css`, `frontend/js/alerts-app.js`, `frontend/js/clock-presentation.js`, y en las revisiones del lector para `inventory-app.js` y `diagnostics-app.js`. El registro de sucesión del runtime no tiene discrepancias en su conjunto de archivos. Ninguno de esos archivos se modificó en esta etapa: todo el código nuevo está fuera de las carpetas desplegadas.

No se alteraron manifiestos, hashes fijados, pruebas o aprobaciones históricas para conseguir un resultado satisfactorio. Resolver esa cadena requiere una revisión separada de los cambios visuales existentes, no sustituir hashes arbitrariamente.

## Aislamiento y estado final

- Todos los clústeres PostgreSQL de estos ensayos fueron temporales, con base `laplata_auth_lab`, puerto distinto de 5432 y comprobación explícita del directorio de datos antes de preparar el esquema.
- El clúster del ensayo final se detuvo. El servidor HTTPS termina al finalizar los tests. No se mantienen workers ni procesos nuevos de monitoreo.
- Los perfiles nativos contienen solo tokens ficticios de laboratorio; se limpian sus archivos DPAPI al terminar. Los directorios y locks vacíos pueden permanecer para inspección.
- Los directorios temporales PostgreSQL/TLS se conservan y se identifican mediante `RESULTADO.json`; no contienen datos de producción. No se forzó eliminación de temporales.
- `REGRESSIONS.json` confirma igualdad de hashes antes/después en los puntos de integración existentes: app backend, autorización antigua, lector, Tauri, configuraciones y paquetes principales.
- No se aplicó una migración, se instaló un ejecutable ni se modificó un acceso directo de producción. El ejecutable nuevo es exclusivamente el adaptador de pruebas y está fuera del árbol de compilación de Tauri habitual.

## Riesgos y etapas pendientes

1. **Integración nativa y visual:** implementar el protocolo dentro del proceso nativo Tauri, pantalla mínima de ingreso/cierre/recuperación y renovación automática; mantener claves renovables fuera del renderer. Mantener Tauri Dev conectado al servidor actual en solo lectura.
2. **Permisos reales:** integrar lectura de datos reales y las operaciones administrativas existentes. En particular, adaptar de forma protegida las funciones SQL de destinos que actualmente exigen `lpsession_`; no basta aceptar el nuevo token en Express. Hacer cumplir la autenticación reciente en las rutas críticas reales, sin posibilidad de omitirla desde el cliente.
3. **Provisión y recuperación:** preparar el alta inicial y la custodia de códigos sin módulo de usuarios, defaults compartidos o autorregistro. La regeneración de códigos y la revocación excepcional necesitan un procedimiento privilegiado probado.
4. **Recursos y almacenamiento:** medir hashing, pools y tráfico con Ubuntu/Node 24/PostgreSQL 16 y límites reales, en aislamiento autorizado. Definir purga acotada de sesiones/pruebas expiradas y retención de tokens usados/auditoría. El prototipo conserva registros para inspección; todavía no debe operar indefinidamente sin mantenimiento.
5. **Claves y respaldos:** incluir la clave de envoltura en custodia protegida con versión/rotación probadas. Un respaldo antiguo puede reintroducir sesiones, contraseñas o códigos anteriores: definir invalidación segura al restaurar antes de abrir acceso. No reutilizar claves ISAPI ni de respaldos para este propósito.
6. **Validación completa:** resolver los fallos de procedencia, ensayar Tauri con HTTPS confiable, un reinicio real de Windows y una segunda PC/perfil autorizado, además del despliegue protegido y su reversión. DPAPI no impide el abuso por malware que ya actúe como el mismo usuario Windows.

**Dictamen:** la primera etapa aporta código y pruebas reales de autenticación, persistencia y recuperación; no cambia el funcionamiento habitual. No autoriza retirar el mecanismo antiguo, desplegar, habilitar escrituras en Dev o modificar el monitoreo. Los bloqueos y límites anteriores siguen abiertos.

## Reproducción local

Desde la raíz del proyecto:

```powershell
cargo build --offline --locked --manifest-path development/persistent-auth-20261202/native/Cargo.toml --target-dir "$env:LOCALAPPDATA\LaPlataMonitorLabs\persistent-auth-20261202-target"
node development/persistent-auth-20261202/test/run-lab.cjs
```

El arnés requiere PostgreSQL 18 y OpenSSL en las rutas locales documentadas en `run-lab.cjs`. Crea y detiene únicamente su propio clúster. No es un instalador de producción. No se guardan contraseñas reales ni credenciales del servidor en estos scripts.
