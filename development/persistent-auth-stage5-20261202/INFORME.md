# Integración de autenticación en el Dev habitual

Fecha: 02/12/2026, Paraguay. Solo desarrollo local; sin despliegue.

## Resultado

`npm run desktop:dev` utiliza ahora **el frontend y el proyecto Tauri habituales**, con el nuevo ingreso administrativo persistente y servicios aislados. Ya no se limita a una aplicación demostrativa separada de las pantallas principales.

La visualización se autoriza como lector sin contraseña administrativa. Para administrar se ingresa con usuario y contraseña; el material renovable queda en DPAPI, se recupera al cerrar/reabrir el comando y se valida con el backend. Están integrados cierre de sesión y recuperación protegida. El laboratorio tiene datos y cuentas ficticias: no utiliza inventario, autorizaciones, claves o base del Ubuntu operativo.

La versión instalada y su acceso directo no se actualizaron. El backend productivo y el guardián tampoco se modificaron. El lector Dev anterior conserva su identidad y sus comandos en `npm --prefix desktop run dev:reader`.

## Implementación

| Área | Comportamiento |
| --- | --- |
| Identidad | `com.laplata.itmonitor.authdev`, distinta de producción y del lector Dev. Indicador permanente de datos simulados. |
| Arranque | `desktop/scripts/dev-auth.cjs` prepara/reutiliza un clúster PostgreSQL local privado y HTTPS loopback. No lee `.env` ni hereda la configuración operativa del backend. |
| Datos duraderos | Base y claves ficticias fuera del repositorio. Claves de envoltura y dispositivos protegidas con DPAPI CurrentUser; directorio privado con ACL usuario/SYSTEM. |
| Tauri | Feature `auth-lab` explícita. Solo debug/Dev, identidad y origen `http://127.0.0.1:1430/` exactos. No registra los comandos legacy ni los del lector independiente en este perfil. |
| Transporte | El host nativo solo admite su servidor HTTPS `127.0.0.1`, comprueba CA/hash/identidad TLS y rechaza otras direcciones, rutas de autenticación antiguas y recorridos malformados. El frontend no recibe tokens renovables. |
| Módulos | Panel, Sucursales, Directorio, Inventario, Diagnósticos, Administración, Alertas e historial reutilizan sus controladores existentes. |
| Escrituras | La UI exige permiso de escritura explícito; el host y servidor verifican la sesión. Un identificador opaco del controlador no es una credencial aceptada por el backend. |
| Acciones críticas | Contraseña reciente y prueba ligada a acción/contenido, sin reutilizar autorizaciones de producción. |
| SQL | Reutiliza el esquema y funciones candidatos de etapas 3/4. Roles runtime/controlador separados, actor vigente, idempotencia y límites de destinos conservados. |
| Dispositivos | XML y red simulados, solo TEST-NET. Crear inventario no autoriza un destino automáticamente. El aplicador real se ensaya con red en memoria, no ejecuta nft ni rutas. |
| Automatización | No se inicia el programador ni workers. La activación global está bloqueada expresamente en el fixture. |
| Transición | Compilación normal sin feature mantiene los comandos y lógica anteriores. No se montaron rutas nuevas en el servidor de producción. |

Los tres destinos preaprobados del fixture son fijos; su autorización no depende de campos editables como el modelo del inventario. Los demás requieren solicitud y confirmación administrativa. El actor se vuelve a validar al aplicar la solicitud. Las consultas lectoras no ejecutan diagnósticos.

## Verificaciones ejecutadas

- **Backend completo: 541 aprobadas, 0 fallidas, 42 omitidas.**
- **Cliente completo: 268 aprobadas, 0 fallidas, 4 omitidas.** Incluye cuatro regresiones nuevas de aislamiento, adaptador, modos de arranque y cancelación de confirmación crítica.
- **Rust normal: 6 aprobadas. Rust con `auth-lab`: 7 aprobadas**, seis compartidas y una nueva de origen/identidad. Sin fallos.
- **Tauri real iniciado mediante el comando habitual:** lectura sin login, navegación de módulos, diagnóstico guardado, login, conservación de selección, diagnóstico manual simulado, cierre normal, nueva ejecución y auto login con el mismo escenario persistido.
- Cierre de sesión, rechazo de escritura sin autorización, recuperación desde formulario, invalidación de sesiones anteriores y login con la nueva contraseña ficticia.
- Rechazo nativo de una URL del Ubuntu operativo antes de enviar solicitudes; rechazo de comandos administrativos anteriores en el perfil nuevo; rechazo de IP real dentro del fixture.
- Destino simulado: contraseña incorrecta rechazada, contraseña válida, solicitud SQL, aplicación protegida simulada, detección, registro y consulta del DVR de ejemplo. Activación de workers rechazada.
- Regresión de arranque: registrar un equipo con modelo `SIMULADOR` no crea autorización de destino ni antes ni después de reiniciar el comando.

Las 46 omisiones son integraciones optativas existentes. No se desactivaron verificaciones para conseguir aprobación. Los logs y JSON en esta carpeta identifican cada suite y fase; las cifras nativas de los dos modos no deben sumarse como trece casos independientes.

La compatibilidad funcional Ubuntu 24.04/Node 24/PostgreSQL 16 de la etapa 4 se conserva como evidencia anterior del núcleo y SQL no modificados. No se volvió a presentar como una ejecución nueva de esta etapa. El fixture visible de Windows utiliza PostgreSQL 18 aislado.

## Problemas resueltos

1. El Dev anterior ocupaba 1430. Se identificó y cerró únicamente esa ventana de `target/debug`, sin actuar sobre el cliente instalado ni cambiar el puerto/origen.
2. El simulador devolvía un modelo genérico que el detector rechazaba. Se corrigió su respuesta a un formato Hikvision compatible, sin modificar el parser operativo.
3. La aplicación de destinos del fixture captura la ruta antes de entrar a los routers, para completar correctamente la sincronización posterior a una solicitud autorizada.
4. Se eliminó la posibilidad de autorizar destinos nuevos al arrancar basándose en campos editables del inventario: solo los tres ejemplos fijos se preaprovisionan; el resto pasa por SQL y su actor válido.
5. Las referencias históricas de procedencia apuntaban a seis fuentes ahora editadas. Se conservaron sus bytes anteriores en snapshots, aceptados exclusivamente cuando su SHA-256 coincide con el registro previo. Se añadió una sucesión **local** exacta; los registros antiguos, las comprobaciones y la revisión runtime permanecen. Ningún registro autoriza despliegue, migración o modificación del cliente instalado.
6. El inicio de PostgreSQL en Windows heredaba tuberías del lanzador y demoraba la continuación aunque la base ya estuviera lista. Se inicia con salida ignorada y log propio, y se comprueban también los errores de `spawnSync`. La corrida posterior preparó los servicios en 1.243 ms; la compilación Tauri es adicional. No se relajaron tiempos de conexión ni controles del backend.
7. Cancelar la confirmación crítica se informa como operación cancelada, sin llamada nativa ni escritura, en lugar de mostrar un falso error de conexión.

## Archivos principales

- `desktop/package.json`: nuevo arranque habitual y comando del lector anterior.
- `desktop/scripts/dev-auth.cjs`, `auth-lab/`: ciclo de vida, fixture, host, DPAPI de claves y simulación protegida de destinos.
- `desktop/src-tauri/Cargo.toml`, `src/main.rs`, `src/persistent_lab.rs`, `tauri.auth-dev.json`: feature y perfil independientes; controles nativos.
- `frontend/js/app.js`, `runtime-policy.js`, `api.js`, `inventory-api.js`, `admin-native.js`, `inventory-app.js`: conexión y autorización de módulos.
- `frontend/js/persistent-auth-bridge.js`, `persistent-auth-ui.js`, `css/persistent-auth.css`, `index.html`: acceso nativo y UI de sesión.
- `desktop/test/persistent-auth-integration.test.js` y pruebas reales de esta carpeta.
- `deployment/linux/auth-dev-client-review/` y `backend/scripts/verify-phase11-succession.cjs`: procedencia exacta local, sin aprobación productiva.

El cuerpo de las autorizaciones anteriores, el lector nativo independiente, `backend/src/app.js`, los servicios operativos y las veinte migraciones originales no se alteraron.

## Qué falta antes de desplegar

1. Paquete y migración aditiva de producción revisados, aprovisionamiento de cuenta real, custodia/rotación de recuperación y retención de sesiones/auditoría. El fixture no es un instalador productivo.
2. Ensayo integral de instalación/reversión con el perfil protegido, recursos y guardián activo. No se puede afirmar que el guardián haya aprobado esta integración por probar el simulador.
3. Admisión definitiva de clientes lectores y configuración corporativa del backend. En desarrollo, el ingreso permitido es exclusivamente el laboratorio loopback; no se publica un lector abierto.
4. Distribución protegida del host/recursos, gestión del certificado y revisión del canal nativo antes de usar credenciales reales.
5. Reinicio físico de Windows, arranque sin red y segunda computadora documentados para la etapa final, expresamente pospuestos en esta solicitud.
6. Durante la transición, recuperar la contraseña nueva no revoca concesiones independientes legacy; ante compromiso de un equipo deben atenderse ambas autoridades.

**Estado:** disponible y funcional al ejecutar `npm run desktop:dev`, con datos simulados y controles de servidor. No desplegado ni aprobado para producción.

Consultar `OPERACION.md` para ingreso, cuenta ficticia inicial, recuperación, conservación de sesión y reinicio de un escenario. Las capturas muestran exclusivamente datos de laboratorio.

Cierre final: 541 pruebas backend y 268 de cliente aprobadas, sin fallos; 42 y 4 integraciones opcionales omitidas respectivamente. Pruebas nativas: 6 por defecto y 7 con auth-lab. El acceso Autorizar sesión del Panel lleva al formulario nuevo en el laboratorio; se verificó foco y permanencia en el Panel en Tauri real. Capturas finales de lectura sin login en 1366, 960 y 480 píxeles.
