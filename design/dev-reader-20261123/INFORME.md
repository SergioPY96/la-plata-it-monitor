# Autorización de lector para Tauri Dev — seguridad y validación

> Actualización posterior: los bloqueos y el despliegue condicionado se completaron el 23/11/2026. Ver [informe final y evidencias](../dev-reader-finalization-20261123/INFORME.md). El resto de este documento conserva el estado histórico previo al despliegue.

23/11/2026. **Implementación local y ensayos aislados completados. No habilitada ni desplegada en el servidor operativo.**

Las pruebas funcionales y de autorización aprobaron. La suite completa del backend conserva seis rechazos de procedencia de las revisiones visuales locales, por lo que **no se aprueba todavía el empaquetado/despliegue de autorización**. No se actualizaron hashes aprobados para ocultar esos rechazos.

## Endpoints y permisos investigados

| GET permitido al lector | Uso y permiso anterior |
|---|---|
| `/api/health`, `/api/branches` | Salud y directorio ya consultables sin administración. |
| `/api/dashboard`, `/api/dashboard/branches/:number/devices` | Panel y observaciones guardadas; autorización administrativa o lectura pública ya concedida al cliente por el servidor. |
| `/api/inventory/access` | Consulta del alcance; ahora informa `authenticated:true`, `read_only:true`, `write_enabled:false`, `dashboard_read_enabled:true` para un lector verificado. |
| `/api/inventory/dvr-overview` | Resumen y tabla DVR con intervalos/resultados; antes exigía `admin.require`. |
| `/api/devices`, `/api/devices/:id`, `/api/devices/:id/channels` | Inventario y canales almacenados; las lecturas existentes no ejecutan diagnósticos. No devuelven credenciales. |
| `/api/devices/:id/diagnostic-overview` | Información técnica, HDD, cámaras y observaciones guardadas; antes exigía administración. Contrato `read_only:true`, `network_requests:0`. |
| `/api/devices/:id/checks`, `/api/devices/:id/recording-checks` | Historial guardado, paginado; antes exigía administración. No ejecutan ISAPI ni búsquedas. |
| `/api/incidents`, `/api/incidents/overview`, `/api/incidents/:id`, `/api/incidents/:id/events` | Alertas, detalle e historial de incidencias, antes protegidos administrativamente. |
| `/api/notifications` | Consulta de avisos; marcar como leídos permanece prohibido al lector. |

Se deniegan **POST, PUT, PATCH, DELETE y HEAD**, rutas desconocidas, consultas administrativas, credenciales, evidencias de compatibilidad en RAM y cualquier ejecución de diagnósticos/grabaciones. Las rutas de monitoreo/configuración no pertenecen a la lista lectora.

Existe una excepción de autenticación estricta: **POST `/api/reader/sessions`**, usada exclusivamente por el componente nativo con una credencial `lprgrant_` exclusiva de lector. Emite una sesión lectora en memoria; no crea una sesión administrativa, no modifica inventario/historial ni otorga escrituras. El frontend no puede solicitarla a través del proxy lector.

## Diseño implementado

- Se reutilizó y completó el prototipo local `reader-access.js`, que aún no estaba desplegado. La identidad lectora se valida antes de los routers mediante un símbolo privado de la solicitud. Solo después de verificar firma, audiencia, vencimiento y registro vigente se autoriza un GET de la lista cerrada.
- Las sesiones `lpread_` están firmadas con HMAC-SHA256, audiencia distinta de administración, nonce y revisión. Duran hasta cinco minutos y nunca más que la credencial. El servidor consulta revocación, revisión y vencimiento en cada acceso. Cambiar revisión, revocar o rotar la clave invalida sesiones anteriores.
- La credencial permanente del lector es independiente de la administrativa. El registro del servidor conserva su SHA-256, no su valor original; la clave de firma queda en configuración externa, fuera del código y PostgreSQL. Sin configuración, el lector queda deshabilitado. Los errores de configuración fallan de forma cerrada.
- La emisión tiene límite de diez intentos por minuto por origen de conexión y almacenamiento acotado del limitador. La auditoría registra acción, identificador opaco y fecha; no registra tokens, contraseñas, claves, IP ni cuerpos de respuestas.
- Se valida el origen cuando existe, usando la lista exacta del backend. No se agregaron orígenes, comodines ni rangos de localhost. Las llamadas nativas siguen requiriendo HTTPS y autorización aunque no sean solicitudes de navegador.
- Las rutas y los validadores actuales siguen delimitando consultas, paginación y contratos. El permiso es una capacidad de aplicación `READ_ONLY`, **no una concesión de administración ni un nuevo rol SQL**. No se cambiaron los privilegios PostgreSQL operativos.

## Cliente y aislamiento

Se reutilizó el transporte nativo de lector preparado para PRUEBAS, ampliando su contexto exclusivamente al perfil **`com.laplata.itmonitor.dev`**, modo nativo de desarrollo y origen exacto **`http://127.0.0.1:1430`**. El cliente normal `com.laplata.itmonitor` no puede usar esos comandos. Los cuatro comandos administrativos continúan rechazándose en Dev antes de acceder a la autorización productiva.

La nueva credencial se almacena en `LocalAppData/com.laplata.itmonitor.dev/reader/credential.dpapi`, protegida para el usuario Windows mediante DPAPI y ACL exclusiva usuario/SYSTEM. No se busca ni importa ninguna clave de Documentos ni del perfil administrativo de producción. El servidor HTTPS queda vinculado dentro del sobre cifrado; el proxy comprueba esa vinculación antes de enviar la credencial.

La sesión corta se conserva solo en memoria nativa, se renueva sin pasar tokens al frontend y admite un único reintento tras un rechazo de sesión. El renderer obtiene datos JSON; no obtiene la credencial permanente, la sesión lectora ni una clave administrativa. El comando nativo solo admite GET de la lista cerrada, no una URL/método arbitrarios. WinHTTP conserva la comprobación del certificado, TLS 1.2/1.3, límites de tiempo/tamaño y rechazo de redirecciones.

El frontend separa **puede leer** de **puede escribir** en inventario, diagnósticos, grabaciones, cámaras, alertas y avisos. Un lector puede abrir datos técnicos/historial y no puede ejecutar verificaciones, guardar credenciales, cambiar incidencias o marcar avisos. Las acciones se bloquean en sus handlers, no únicamente en botones. En Dev también permanecen el bloqueo general de escrituras y el fieldset administrativo deshabilitado.

Si falta el lector se muestra un mensaje específico y se mantienen las lecturas públicas existentes. Un error TLS, revocación o vinculación incorrecta no se degrada silenciosamente a una lectura anónima protegida. Las vistas mantienen datos previos como desactualizados ante errores temporales. El detalle técnico oculta resultados ante un rechazo 401/403. La sesión lectora se renueva en nativo sin reemplazar filtros o selección.

## Archivos principales

| Área | Archivos |
|---|---|
| Autorización backend | `backend/src/security/reader-access.js`, `backend/src/app.js` |
| Configuración externa opcional | `backend/src/windows-service/environment.js`: admite `LAPLATA_READER_CONFIG` fuera de la release, en el directorio privado configurado |
| Proxy nativo compartido | `desktop-preview/src-tauri/src/reader.rs`; registro desde `desktop/src-tauri/src/main.rs` |
| Aprovisionamiento separado | `desktop-preview/provision-reader.ps1`, parámetro `-ReaderProfile Development` |
| Transporte cliente | `frontend/js/reader-native.js`, `frontend/js/inventory-api.js` |
| Permisos de las vistas | `inventory-app.js`, `device-views.js`, `dvr-inventory.js`, `diagnostics-app.js`, `recordings-app.js`, `incidents-app.js`, `notifications-app.js` |
| Pruebas | `backend/test/reader-access.test.js`, `reader-postgres.integration.test.js`; `desktop/test/dev-reader.test.js`, `dev-reader-ui.test.js`; pruebas Rust de contexto y rutas |

No se modificó `.env`. No se requieren migraciones. La variable opcional no habilita por sí misma un servidor sin configuración de lector válida.

## Resultados de las pruebas

| Conjunto | Resultado |
|---|---|
| Cliente completo, última ejecución | **214 aprobadas, 0 fallidas, 4 omitidas**, 218 totales. |
| Regresiones focalizadas de permisos/transporte/UI | Aprobadas; ver `critical.log`. |
| Rust/Tauri nativo | **6 aprobadas, 0 fallidas**, `cargo exit=0`. |
| Ubuntu nativo, Node 24 / PostgreSQL 16 | **31 aprobadas, 0 fallidas, 0 omitidas**. |
| Backend completo | **475 aprobadas, 6 fallidas, 38 omitidas**, 519 contando subpruebas. Los seis rechazos se detallan abajo. |
| Tauri real + HTTPS + lector | Intercambio nativo y rol lector, Inventario, Diagnósticos y Alertas aprobados con datos explícitamente ficticios. |

Las cuatro omisiones del cliente son las integraciones opcionales Edge/PostgreSQL preexistentes. No se cuentan como aprobadas ni se ejecutaron contra producción.

### Ensayo Ubuntu/PostgreSQL 16

Se transfirió únicamente un payload de pruebas, verificando SHA-256, y se ejecutó sobre una copia temporal de la release en una red privada. El proceso no tenía acceso a configuración privada, PostgreSQL operativo ni destinos DVR. Conservó CPU 25%, memoria 384 MiB, procesos 96, límites de I/O y duración máxima; el guardián operativo permaneció intacto.

Se creó un clúster PostgreSQL 16 temporal y una base ficticia con las migraciones existentes, dispositivos, comprobaciones, incidencias, programación y una credencial AES-GCM **ficticia**. Se probaron los GET de la aplicación real y los rechazos de escrituras/administración. Una huella de **todas las tablas de la fixture** antes/después y los snapshots específicos confirmaron conservación de datos y configuración. No se crearon filas administrativas ni se invocó el diagnóstico simulado.

El clúster y directorio temporal de ejecución se eliminaron; no quedaron procesos de ese laboratorio. Evidencia: `UBUNTU-NATIVE.json`. La preparación de laboratorio conserva sus informes y payload sin secretos operativos, fuera de la release activa.

### Tauri real y HTTPS

Se usó un servidor HTTPS en loopback con datos, clave y credencial lectores ficticios. Se comprobó el rechazo de un certificado inicialmente no confiable **antes de transmitir credenciales**. Después se probó el transporte WinHTTP real con el certificado temporal aprobado en Windows. No se desactivó la validación TLS ni se distribuyeron claves privadas.

Se verificaron inventario con modelo/intervalo/observación, lectura del estado técnico y alertas; renovación real al cambiar revisión; rechazo real tras revocación; denegación nativa de rutas administrativas/ejecución y de los cuatro comandos administrativos. Las solicitudes observadas fueron GET y POST exclusivo de emisión lectora; ninguna escritura de aplicación o consulta ISAPI. Evidencia: `NATIVE-LAB.json` y capturas.

El primer ensayo visual expuso una condición de carga con la autorización obtenida mientras Dispositivos estaba oculto. Se añadió un refresco de inventario guardado al finalizar su apertura/carga autorizada en Dev, sujeto a los límites y al bloqueo de solicitudes en curso existentes. No se agregó un diagnóstico ni un temporizador. La regresión cubre ese escenario y la validación posterior mostró el inventario.

La prueba negativa TLS corresponde a la primera fase con el mismo certificado; la pasada final reutilizó esa confianza temporal ya aprobada, sin otra importación. La retirada del certificado requirió confirmación nativa de Windows y se completó con `certutil`; `CLEANUP.json` confirma que ambas confianzas temporales y la credencial DPAPI ficticia quedaron retiradas. El harness llegó a completar sus aserciones antes de su fase de limpieza; esta se verificó separadamente al cerrarse su diálogo de Windows. No se presenta la salida interrumpida de esa fase como un proceso completo de laboratorio con exit 0.

### Seis rechazos pendientes de procedencia

1. `alert-cards-provenance`: el contrato positivo histórico no reconoce el HTML/cliente de los rediseños locales nuevos.
2. `linux-delivery-6517`: el constructor histórico rechaza transitivamente esas fuentes fuera de su revisión fijada.
3. `linux-pilot-6518`: mismo bloqueo de procedencia al construir el paquete del perfil protegido.
4. `native-test-provenance`: la comprobación histórica general encuentra la revisión visual posterior no aprobada.
5. `visual-dev-provenance`, caso positivo de bytes exactos: corresponde a la revisión aprobada anterior, no al Directorio técnico/Dispositivos/lector actuales.
6. `visual-dev-provenance`, fixture de alteraciones: su baseline positivo toma esas fuentes actuales y deja de representar la revisión congelada anterior.

No son fallos de autorización detectados por las pruebas lectoras, pero **siguen siendo bloqueos reales del paquete**. No se quitaron verificadores, alteraron sus pins ni forzaron resultados. Debe revisarse y registrar la sucesión de fuentes exacta antes de autorizar una release; las pruebas históricas deben usar sus snapshots correctos y conservar los rechazos de alteración.

## Estado operativo y siguiente fase, todavía no autorizada

La comprobación final mostró la release operativa **`20261120T195424Z-08e6a7ee`** sin cambios de fuentes, servicio activo, guardián saludable y `readerConfigured:false`. HTTPS `/api/health` desde Windows respondió 200. El lector no se instaló ni habilitó en Ubuntu. No se crearon credenciales lectoras reales.

El ejecutable y acceso directo productivos se conservaron: SHA-256 `bac751af380e9e7dbe7f9f38976c51f6c0eb4ab16633a7857dc899a5f1fffd03`. No se accedió a archivos DPAPI administrativos de producción. No se modificaron intervalos, DVR, incidencias, históricos, Nginx, nftables ni configuraciones operativas. No se realizó push.

Antes de habilitar el lector real se requiere:

1. Revisar y resolver los seis bloqueos de procedencia sin relajar los verificadores; ejecutar de nuevo la suite completa y generar un paquete de alcance exacto.
2. Revisar el fichero externo del lector y sus permisos con el perfil protegido instalado. `readReaderConfig` exige archivo regular, sin enlace, tamaño acotado, propietario root/usuario de servicio y permisos solo de propietario en Linux. Preparar acceso mínimo legible por el servicio sin permisos de modificación de directorios. La incorporación a las atestaciones y el flujo de cambios/revocaciones debe aprobarse explícitamente; no excluir archivos del guardián para arrancar.
3. Respaldar release, configuración y base mediante el mecanismo existente, conservar manifiestos y evidencia de restauración, y probar el rollback del paquete exacto. No se ha ejecutado una restauración ni una pausa de producción en esta etapa.
4. Desplegar inicialmente el código con lector deshabilitado, comprobar producción/guardián/HTTPS y obtener autorización de habilitación. Provisionar entonces un grant exclusivo, una clave de firma independiente y su vencimiento/revisión, fuera del repositorio; preservar el origen Dev exacto.
5. Entregar la credencial exclusivamente por un canal aprobado al usuario Windows y ejecutar una vez el aprovisionamiento DPAPI, sin usar la autorización administrativa. Comprobar GET reales, renovación y revocación antes de ampliar el uso.

Comando de aprovisionamiento **solo después de esa aprobación y emisión**, no ejecutado contra Ubuntu:

```powershell
powershell.exe -NoProfile -File desktop-preview/provision-reader.ps1 -ReaderProfile Development -Server https://10.0.111.140:9443
```

El script solicita el nuevo grant con entrada segura, rechaza formatos administrativos y no sobrescribe una credencial existente. Después se abre `npm run desktop:dev` normalmente; no se necesitan claves administrativas por sesión.

### Reversión prevista

Retirar/revocar exclusivamente la credencial lectora y restaurar el fichero externo/variable opcional bajo el mecanismo protegido; si falla el nuevo código, recuperar la release y atestación previas mediante el actualizador existente. No se requiere revertir esquema SQL ni tocar inventario/monitoreo. La revisión de paquete exacto y prueba de ese rollback siguen siendo condiciones anteriores a despliegue, no aprobaciones implícitas de este informe.

## Evidencia visual y limpieza pendiente

- [Inventario simulado](captures/inventory-lab.png).
- [Diagnósticos guardados simulados](captures/diagnostics-lab.png).
- [Alertas simuladas](captures/alerts-lab.png).

La revisión automática rechazó la eliminación recursiva de dos directorios temporales con el motivo **«blocked by policy»**. No se forzó ni se intentó borrar mediante otro mecanismo. Sus rutas exactas están en `CLEANUP.json`; contienen únicamente archivos y claves ficticios del laboratorio, cuyas CA ya no son confiables. Queda pendiente su limpieza manual controlada. La credencial DPAPI temporal ya fue eliminada y no queda una sesión lectora de producción.
