# Recuperación administrativa ante pérdida de la PC Windows

01/12/2026, Paraguay. Diagnóstico de código y documentación. No se abrieron secretos, archivos DPAPI o sobres cifrados; no hubo conexiones remotas, pruebas, instalación, cambios de credenciales, autorizaciones o Ubuntu.

## Conclusión

**Es técnicamente posible autorizar otra PC sin utilizar la computadora anterior, si se conserva una autoridad de recuperación independiente: acceso autorizado al servidor y la credencial principal vigente, o una custodia independiente recuperable.**

Instalar el ejecutable no concede permisos. Hay componentes de recuperación y aprovisionamiento ya implementados, pero **no se encontró un procedimiento integral, vigente y probado de recuperación desde una segunda PC después de perder la única administradora**. La custodia externa documentada no cubre por sí sola ese escenario.

## Qué depende de la PC y qué permanece en el servidor

| Elemento | Función y efecto de perder la PC |
|---|---|
| `administration/authorization.dpapi` de producción | Guarda el grant del cliente. Perderlo impide recuperar esa autorización desde el perfil local; no destruye los datos del monitor. |
| `administration/server.dpapi` | Vincula el cliente al origen HTTPS permitido. Una PC nueva requiere su propio aprovisionamiento de vinculación. Cambiar solo la URL visible no lo sustituye. |
| `admin-key.dpapi` en Documentos | Contiene la credencial principal protegida para el usuario/perfil Windows. El alta inicial la utiliza internamente. Copiar el archivo no garantiza poder descifrarlo en otro equipo o perfil. |
| `INVENTORY_ADMIN_TOKEN_SHA256` en Ubuntu | Permite verificar la credencial principal; el hash no permite recuperarla ni generar el token original. |
| `/etc/la-plata-it-monitor-pilot/admin/operator.json` | El diseño conserva una copia operativa de la credencial principal en Ubuntu, protegida y utilizada por herramientas propias. Es una posible autoridad independiente de la PC; esta revisión no certificó su existencia/contenido actual en vivo. |
| PostgreSQL | Conserva inventario, diagnósticos, incidencias y hashes/auditoría de grants y sesiones. Una copia de la base no entrega los tokens originales. |
| Backend, guardián y observador del piloto | Operan desde Ubuntu con sus controles propios. La pérdida de la PC no los detiene ni revoca automáticamente su configuración. |

La protección DPAPI es CurrentUser. La aplicación no implementa un mecanismo de portabilidad de sus archivos a otro perfil. Una recuperación corporativa completa de Windows/DPAPI puede depender de material de recuperación y políticas del dominio no comprobados aquí; el mismo nombre de usuario o acceso a Documentos compartidos no demuestra que estén disponibles.

## Qué permiten hoy los mecanismos existentes

1. El backend permite crear autorizaciones independientes de 30 días mediante `POST /api/admin/authorizations`, usando la **credencial principal** por HTTPS. No requiere aprobación de una sesión de la PC anterior.
2. Un grant de una segunda PC permite administración operativa de equipos, diagnósticos y programación conforme a los permisos actuales. **Una sesión delegada no puede por sí sola dar de alta o revocar arbitrariamente otros clientes:** esas rutas exigen la credencial principal.
3. El cliente nuevo puede guardar su propia vinculación y grant mediante DPAPI y luego recuperar sesiones cortas. No necesita importar el grant de la computadora anterior.
4. El administrador principal puede listar las autorizaciones y revocar por ID la del equipo perdido, aunque ese equipo esté apagado o destruido. No hace falta ejecutar «Revocar este equipo» desde él.
5. El código histórico del aprovisionamiento 6.5.26 usa una clave pública efímera del destinatario para entregar cifrada la credencial y protegerla con DPAPI en destino. Hay primitivas criptográficas reutilizables, pero sus scripts fijan rutas, huellas y estados históricos: **no son un recuperador genérico listo para ejecutar en el despliegue actual**.

La documentación 6.5.28 menciona recuperación por el poseedor legítimo de la clave principal y aprovisionamiento para otro usuario/servidor. No incluye un ensayo de desastre completo desde una PC nueva, ni sustituye un mecanismo de custodia externo independiente.

## Requisitos de una PC nueva

- Cliente Windows de producción aprobado e íntegro; no el perfil Dev de solo lectura.
- Usuario Windows autorizado, con perfil DPAPI y almacenamiento local protegido propios.
- Certificado **público** de la CA interna, obtenido por un canal confiable y validando su huella. No exportar claves privadas TLS para instalar confianza.
- Conectividad a `https://10.0.111.140:9443` y autorización exacta del origen de red que Ubuntu observe.
- Vinculación protegida al servidor y un grant nuevo emitido por la autoridad legítima.
- Operador de infraestructura autorizado para recuperar/provisionar, con independencia de la PC perdida.

La política documentada de acceso HTTPS/nftables autorizó inicialmente solo `192.168.12.41`. No se puede asumir que otra IP está permitida. Aprobar una segunda PC podría exigir cambios protegidos de la política del servidor y sus atestaciones; no se debe abrir una subred, suplantar la IP anterior ni desactivar el guardián.

No se consultó la lista efectiva actual en Ubuntu; debe verificarse antes de una futura intervención. Si el cambio exige pausa del backend, deberá coordinarse sin interferir con el piloto 01/03. Ninguno de estos requisitos fue aplicado durante esta revisión.

## Escenarios de recuperación

| Situación | Resultado y ruta segura |
|---|---|
| PC averiada; acceso autorizado al servidor y credencial principal disponible | Se puede emitir una autorización nueva y aprovisionar otra PC, sin usar la anterior. Conservar inventario e historial; revocar por ID el grant perdido cuando proceda. |
| PC perdida/robada; servidor accesible | Además de recuperar acceso, tratar el incidente: revocar grants del equipo y evaluar exposición del perfil y de la clave principal. Rotar la principal solo si corresponde, mediante mantenimiento protegido. |
| Otra PC ya autorizada con grant vigente | Puede mantener la administración operativa. Su grant no convierte automáticamente a su usuario en autoridad para emitir nuevas autorizaciones. |
| Solo quedan `admin-key.dpapi`/grant cifrados de la PC vieja | No hay recuperación garantizada sin el material DPAPI correspondiente o sin reaprovisionamiento desde una autoridad independiente. No copiar estos archivos como supuesto método de migración. |
| Solo queda la base de datos o su respaldo | Sus hashes no reconstruyen tokens. Restaurar una base antigua no soluciona el secreto perdido y puede reactivar autorizaciones previamente revocadas. |
| Se perdió también la credencial principal, pero existe acceso legítimo de infraestructura a Ubuntu | Puede prepararse una rotación controlada y un nuevo aprovisionamiento. No exige reinstalar Ubuntu, pero requiere cambios de entorno, consumidores y atestaciones, con respaldo y prueba previa. No es una acción automática del cliente. |
| No existe credencial recuperable, acceso a Ubuntu ni una custodia independiente utilizable | Hay bloqueo administrativo real. La aplicación no contiene una contraseña maestra de rescate; se necesita recuperación autorizada de infraestructura. El monitoreo puede continuar mientras sus controles sigan satisfechos. |

No confundir un fallo físico con compromiso: no se necesita rotar toda la autoridad por defecto cuando únicamente se perdió un grant. En cambio, si el perfil comprometido podía usar la clave principal de Documentos, revocar solamente su grant puede ser insuficiente.

## Cobertura real de la custodia documentada

La custodia 6.5.23 contiene:

- `isapi-aes.key`;
- `backup-restore.key`;
- `backup-recipient.pem`.

**No contiene el token administrativo principal**, credenciales SSH ni claves privadas TLS. El propio informe limita su verificación a la cuenta/perfil DPAPI destinatario y no declara recuperación desde otra cuenta o sin ese perfil.

Por tanto, «hay respaldo cifrado y custodia en Documentos» no demuestra que pueda recuperarse la administración tras perder esa PC y su material DPAPI. Tampoco basta que Documentos esté en un recurso compartido: la disponibilidad del archivo y la capacidad de descifrarlo son requisitos diferentes.

## Propuesta segura, sin implementar

### Preparación preventiva

1. Designar responsable y suplente de infraestructura con acceso de emergencia independiente, sujeto a aprobación y auditoría. Evitar que todo ese acceso resida únicamente en la PC administradora.
2. Mantener una segunda estación previamente aprobada por red/TLS, con un grant administrativo propio, revocable y con seguimiento de vencimiento. No clonar el perfil o grant de la primera.
3. Definir una custodia recuperable de la autoridad principal, por ejemplo una bóveda corporativa con control de acceso fuerte, doble aprobación y registro de uso. Esta es una propuesta: no se presupone que exista actualmente. La recuperación no debe depender exclusivamente del DPAPI de la PC protegida.
4. Documentar cómo aprovisionar y retirar clientes, qué datos deben conservarse y cómo revocar por ID el equipo perdido. Corregir primero la limitación ya detectada del botón de reautorización para grants existentes/vencidos si el nuevo procedimiento la necesita.

### Flujo recomendado al recuperar una PC

1. Verificar identidad del solicitante y aprobación; identificar el grant anterior sin mostrar sus secretos.
2. Comprobar salud/guardián, red permitida y respaldo, sin alterar intervalos. Si se necesita modificar política, planificarlo como intervención independiente autorizada.
3. Validar ejecutable, HTTPS y CA pública en la PC nueva; generar allí su material efímero de recepción.
4. Emitir en el entorno protegido del servidor **solo un grant delegado nuevo** y entregarlo cifrado al destinatario. Guardarlo en el perfil nuevo con DPAPI y crear la vinculación HTTPS mediante un aprovisionador revisado. Preferir este flujo a replicar la clave principal en todas las estaciones.
5. Validar la sesión y permisos con lecturas de información almacenada. Probar denegaciones de seguridad en aislamiento, sin diagnósticos reales ni escrituras de prueba en producción.
6. Revocar el grant perdido si corresponde, registrar nueva identidad/vencimiento y retirar el material temporal conforme al procedimiento aprobado. No rotar la clave principal salvo necesidad justificada.

Ese aprovisionamiento delegado es compatible con el formato actual de `authorization.dpapi` y con `admin_restore`, pero **no se encontró un asistente integral ya probado que lo realice en una PC nueva**. Antes de usarlo deben prepararse/validarse los controles de entrega, importación y sustitución. Los helpers antiguos entregaban la clave principal; no deben usarse como si ya aceptaran grants delegados.

### Ensayo de recuperación que falta

En una PC/perfil de prueba limpio, sin acceso a los archivos ni al perfil de la PC original: instalar el cliente, establecer confianza y red aprobadas, aprovisionar un grant distinto, consultar datos almacenados, verificar aislamiento, revocar el grant de prueba y demostrar recuperación sin imprimir secretos. Incluir pérdida del perfil, grant vencido/revocado, indisponibilidad del recurso Documentos y fallo de entrega. Primero hacerlo con backend y credenciales ficticios; cualquier ensayo real requiere autorización específica.

No se recomienda añadir una puerta trasera, eliminar vencimientos, distribuir claves privadas TLS, desactivar DPAPI/HTTPS o restaurar una base antigua para recuperar permisos.

## Riesgos de una rotación de la clave principal

`verifySession` vincula las autorizaciones a `issuer_hash`. Una rotación invalida las delegaciones anteriores al aplicar el nuevo hash. Además, herramientas de salud y el observador del piloto consumen la credencial operativa propia del servidor; su actualización debe coordinarse. Por tanto, no usar la rotación como primera respuesta automática ni ejecutarla durante el piloto sin una intervención expresamente autorizada.

La pérdida de Windows por sí sola no detiene el scheduler de Ubuntu. No se recupera la administración cambiando los intervalos, desactivando el piloto o modificando DVR.

## Fuentes revisadas

- `desktop/src-tauri/src/admin_auth.rs`: DPAPI, vinculación, bootstrap, alta y recuperación de sesión.
- `backend/src/routes/admin-authorizations.js` y `inventory/authorizations.js`: alta/lista/revocación principal, sesiones, hashes y auditoría.
- `deployment/linux/production-6528/OPERACION.md`, `INFORME.md`, `WINDOWS-PROVISIONING.json`: procedimiento actual y vinculación de la estación original.
- `deployment/linux/production-6526/admin-client.cjs` y `server.py`: entrega cifrada histórica y copia operativa de la credencial en Ubuntu. Se leyeron como código; no se ejecutaron.
- `deployment/linux/production-6523/export_custody.cjs`, `verify_custody.cjs` e `INFORME.md`: contenido exacto y límites de la custodia.
- `deployment/linux/production-6525/INFORME.md` y `production-6528/client-access.cjs`: acceso de red por cliente y política HTTPS protegida.
- [Revisión administrativa anterior](../admin-authorization-review-20261201/INFORME.md): plazos, separación del monitoreo y limitación de reautorización.

No se verificaron en vivo la disponibilidad de la credencial principal, la política de red, copias corporativas de DPAPI ni la capacidad actual de recuperación por otro operador. No se afirma un ensayo de desastre satisfactorio. Solo se añadió esta documentación; no se modificó código ni se realizaron pruebas o cambios reales.
