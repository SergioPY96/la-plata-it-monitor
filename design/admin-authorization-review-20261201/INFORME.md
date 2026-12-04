# Autorización administrativa del cliente Windows de producción

01/12/2026, Paraguay. Análisis exclusivo del código. Sin consultas remotas, acceso a secretos, ejecución de pruebas, cambios de autorizaciones, Ubuntu, PostgreSQL o piloto 01/03.

## Qué significa «Equipo autorizado hasta 05/12/2026»

La fecha corresponde al vencimiento de la **autorización administrativa delegada de ese cliente Windows**, no al servicio Ubuntu ni a las credenciales de los DVR. El texto se construye con `authorization_expires_at`, devuelto por el servidor al emitir una sesión, y se presenta en horario de Paraguay.

El plazo de la autorización es de 30 días desde el alta según `now()+interval '30 days'` de PostgreSQL. No se debe interpretar 05/12 como las 23:59 de ese día: manda la fecha **y hora exactas** del vencimiento. En esta revisión no se consultó el registro real para confirmar su timestamp o vigencia actual.

Hay dos plazos diferentes:

- **Autorización del equipo:** hasta 30 días, guardada como grant protegido por DPAPI CurrentUser y vinculado al servidor HTTPS.
- **Sesión administrativa:** hasta 15 minutos y nunca más allá del vencimiento de la autorización principal. Se mantiene en memoria del frontend; la emisión de nuevas sesiones no extiende los 30 días.

El cliente renueva automáticamente la sesión, normalmente antes de 12 minutos o un minuto antes de su vencimiento cuando corresponda. Reintenta fallos transitorios de forma limitada; ante un rechazo definitivo deshabilita permisos y pausa esa recuperación automática. Una lectura GET puede repetirse una vez tras recuperar una sesión; las escrituras no se reproducen automáticamente.

## Funciones al vencer o revocar la autorización

El backend comprueba tanto la sesión como la autorización principal en cada validación. Una sesión todavía existente no conserva acceso después del vencimiento/revocación del grant. El resultado habitual es HTTP 401 y la interfaz pierde `canWrite` y el acceso protegido.

| Función | Efecto de quedar sin autorización válida en producción |
|---|---|
| Registrar, editar, reemplazar o administrar equipos/canales | Bloqueada. |
| Detectar DVR y ejecutar diagnóstico manual | Bloqueada. |
| Guardar credenciales del DVR | Bloqueada. |
| Cambiar intervalos, monitoreo individual/global o grabaciones automáticas | Bloqueada. No se cambian ni desactivan sus valores existentes por el vencimiento. |
| Consultar Inventario DVR enriquecido | Bloqueada (`/inventory/dvr-overview`). |
| Consultar diagnóstico detallado e historial de comprobaciones | Bloqueada en las rutas protegidas. |
| Consultar Alertas, historial de incidencias y notificaciones | Bloqueada su consulta protegida; no implica que dejen de existir o generarse. |
| Dashboard y estados observados de sucursales | Sus rutas `/dashboard...` requieren autorización en el código revisado. No debe asumirse que seguirán actualizándose solo porque el panel abre sin login. |
| Información pública existente | Salud/conexión, directorio `/branches` y GET básicos de inventario/channels mantienen las reglas públicas existentes. No equivalen al diagnóstico protegido completo. |
| Programador automático Ubuntu, guardián, comprobaciones y nuevas incidencias | No dependen de la autorización de este equipo Windows; continúan bajo sus controles propios. |

Que la ventana siga abierta o conectada por HTTPS no garantiza que los datos protegidos sigan actualizándose. La información visible puede ser anterior o quedar restringida; un bloqueo de consulta no significa cero incidencias.

## Cómo funciona «Autorizar este equipo · 30 días»

El botón solicita confirmación al usuario y llama al comando nativo `admin_enroll`.

### Primera alta, cuando no existe `authorization.dpapi`

1. Verifica la identidad/contexto de la ventana, servidor HTTPS y vinculación local.
2. Busca la entrega administrativa cifrada `admin-key.dpapi` en Documentos mediante la carpeta conocida de Windows, compatible con Documentos redirigidos. Solo la descifra internamente para su uso; no envía la clave al frontend.
3. Con esa credencial principal solicita `POST /api/admin/authorizations`.
4. El backend crea una autorización independiente de 30 días y registra auditoría. Hay límite de 32 autorizaciones principales vigentes por emisor.
5. El nativo guarda el grant en el perfil local de producción mediante DPAPI y permisos restringidos.
6. Solicita una sesión corta en `POST /api/admin/sessions` y el frontend verifica `/inventory/access`.

El alta escribe únicamente sus tablas de autorizaciones/sesiones/auditoría; no crea equipos ni activa diagnósticos.

### Con una autorización ya guardada: hallazgo importante

El código Rust hace el alta únicamente con la condición:

```rust
action=="enroll" && !file.exists()
```

**Si el archivo existe, el botón reutiliza ese mismo grant y solicita otra sesión. No amplía la fecha de vencimiento ni crea otros 30 días.** «Comprobar autorización» también recupera una sesión; no renueva el plazo principal.

En consecuencia:

- Pulsarlo ahora, mientras siga vigente la autorización existente, no garantiza mover la fecha 05/12.
- Con un grant vencido pero todavía guardado, puede volver a recibir rechazo. No hay endpoint de extensión del vencimiento en el router administrativo revisado.
- Un restore rechazado no borra el grant local; es una protección deliberada. No corresponde borrar DPAPI manualmente para forzar otra alta.
- La ruta explícita de revocación puede retirar el grant local. No debe confundirse con renovación automática ni ejecutarse durante esta auditoría.
- Hay una limitación adicional de interfaz: `nativeSaved` comienza falso y solo se marca tras recuperar una sesión válida. Al abrir de nuevo la aplicación con un grant ya vencido, «Revocar este equipo» puede quedar deshabilitado aun existiendo el archivo. Las pruebas de interfaz con doubles no sustituyen revisar este caso del código nativo.

Esto justifica una mejora futura de renovación/reautorización explícita con pruebas de grant existente y vencido. No fue implementada ni se propone desactivar el vencimiento o habilitar renovaciones de grants revocados sin nueva aprobación.

## Efecto sobre monitoreo, piloto y lector Dev

| Mecanismo | Almacenamiento/alcance | Relación con la autorización Windows |
|---|---|---|
| Administración de producción | Grant DPAPI producción; sesiones/autorizaciones en PostgreSQL; 30 días / 15 minutos | Es el mecanismo analizado. |
| Lector Dev | Grant DPAPI Dev separado; configuración externa de lector y firma propia; sesiones de hasta 5 minutos | No se renueva, revoca ni habilita al autorizar producción. Conserva su vencimiento independiente. |
| Monitoreo Ubuntu | `monitoring_control`, agendas, runtime y controles del guardián | No consulta las tablas de autorización Windows para ejecutar su ciclo. |
| Observador/reversión piloto 01/03 | Servicio y estado propios; credencial del servidor en su archivo protegido | No consume el grant DPAPI ni la sesión de esta aplicación Windows. |

Una alta normal mediante las rutas administrativas existentes no requiere instalar código, cambiar el archivo lector, reatestar configuración ni reiniciar backend/PostgreSQL. Por su alcance, no cambia intervalos ni configura DVR. Comparte PostgreSQL con el resto de la aplicación y puede fallar si hay problemas de recursos, pero no contiene una pausa del scheduler ni una modificación de sus agendas.

**Distinción importante:** rotar la clave administrativa principal del servidor sí invalida las delegaciones asociadas a su `issuer_hash` y podría afectar otros consumidores de esa clave. No es necesario hacerlo para autorizar un equipo y no debe confundirse con renovar su grant. Tampoco debe usarse una sesión administrativa de producción como solución para el lector Dev.

El texto de 30 días y la autorización persistente de operación del backend son controles diferentes. El vencimiento del primero no debe parar el servicio; siguen vigentes las paradas por fallas de seguridad propias del backend/guardián.

## Fuentes y alcance de la revisión

- [inventory-app.js](../../frontend/js/inventory-app.js:43): recuperación, mensaje de fecha, renovación de sesión y permisos de las vistas; confirmación del botón alrededor de la línea 252.
- [admin_auth.rs](../../desktop/src-tauri/src/admin_auth.rs:39): DPAPI, alta condicional a inexistencia del archivo, sesión y revocación explícita.
- [authorizations.js](../../backend/src/inventory/authorizations.js:5): plazos, alta, validación, revocación y auditoría.
- [admin-authorizations.js](../../backend/src/routes/admin-authorizations.js:5): endpoints existentes; no hay endpoint de extensión del plazo.
- [admin.js](../../backend/src/inventory/admin.js): validación de sesiones y clave principal.
- Routers `inventory.js`, `diagnostics.js`, `monitoring.js`, `dashboard.js`, `incidents.js` y `notifications.js`: separación entre lecturas públicas y protegidas.
- `monitoring/service.js`, `pilot-operational-20261130/runner.cjs` y `ops.cjs`: independencia del programador y observador respecto de la sesión Windows.
- `security/reader-access.js` y `desktop-preview/src-tauri/src/reader.rs`: autorización Dev separada.
- Migración 013: las autorizaciones son independientes del monitoreo y conservan auditoría.

Se compararon localmente los hashes de `inventory-app.js`, `admin-native.js`, `recordings-presentation.js` y `admin_auth.rs` con el manifiesto de fuentes Windows r5 del 27/11: **los cuatro coinciden**. No se inspeccionaron los bytes del backend instalado ni los registros SQL actuales en esta etapa.

Se leyeron las pruebas existentes de autorización e inventario como documentación del contrato. No se ejecutaron suites, comandos nativos, API, SSH ni SQL: el alcance pedido fue exclusivamente análisis del código. Solo se añadió este informe y evidencia de la revisión.

## Conclusión

El 05/12 es una caducidad de acceso del cliente, no del monitoreo. Al vencer se bloquean administración y consultas protegidas, pero no se detienen los diagnósticos automáticos ni el piloto por ese motivo. El botón actual de 30 días es un alta inicial, **no una extensión fiable del grant ya guardado**. Su futura mejora debe tratarse como reautorización explícita y mantener completamente separado el lector Dev.
