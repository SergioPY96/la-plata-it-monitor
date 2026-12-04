# Acceso con usuario de dominio — investigación inicial

01/12/2026, Paraguay. Solo consultas locales, una consulta de lectura sobre el usuario actual en Active Directory, análisis del código y documentación oficial. Sin modificaciones del dominio, Ubuntu, aplicación, credenciales, autorizaciones o piloto 01/03.

## Resultado comprobado

**Tu usuario corporativo existe y está habilitado en Active Directory. Es técnicamente viable integrarlo, pero La Plata IT Monitor todavía no tiene implementada esa autenticación.**

| Dato | Resultado observado |
|---|---|
| PC | `LPIT077` |
| Pertenencia a dominio | `PartOfDomain=True`, `DomainJoined=YES` |
| Dominio DNS | `grupobaudelet.com` |
| Cuenta Windows | `GRUPOBAUDELET\5200788` |
| UPN devuelto por Windows y AD | `5200788@laplata.com.py` |
| Estado de la cuenta consultada | `Enabled=True` |
| Inicio de sesión indicado por Windows | `GBDC02` |
| Unión a Microsoft Entra | `AzureAdJoined=NO`, `EnterpriseJoined=NO` |
| Cuenta de trabajo registrada | `WorkplaceJoined=YES`, nombre registrado `GLOBALRED` |
| WAM predeterminado | `WamDefaultSet=NO` |

La diferencia entre el sufijo UPN `laplata.com.py` y el dominio DNS `grupobaudelet.com` es un dato que debe respetar la integración: no se deben inventar ni reemplazar sufijos para construir el usuario.

`WorkplaceJoined=YES` indica que hay una cuenta registrada de Microsoft Entra en el contexto del usuario. **No demuestra que este usuario de AD esté sincronizado con ese tenant, que haya una aplicación registrada para el monitor o que exista autorización para integrarla.** `AzureAdJoined=NO` tampoco demuestra que la empresa no utilice Microsoft 365. Referencia: [estados de dsregcmd, Microsoft](https://learn.microsoft.com/en-us/entra/identity/devices/troubleshoot-device-dsregcmd).

El usuario indicó que desconoce si la empresa utiliza Entra ID o AD FS. Esa disponibilidad permanece pendiente de confirmar con Infraestructura; no se atribuye un proveedor al dominio por su nombre o por el registro de una cuenta de trabajo.

## Consultas realizadas y límites

- Variables de contexto de Windows y `Win32_ComputerSystem`: pertenencia al dominio y nombre del equipo.
- `whoami /upn`: identidad UPN actual.
- `dsregcmd /status`: se seleccionaron solo estados de unión/registro y nombre de organización. No se guardó su salida completa, identificadores de dispositivos/tenant, certificados o tokens.
- `Get-ADUser` exclusivamente sobre la cuenta actual, usando `-AuthType Negotiate` y el servidor de inicio de sesión ya indicado por Windows. Solo se seleccionaron `Enabled`, `SamAccountName` y `UserPrincipalName`. Usó la sesión Windows existente; no se solicitó ni pasó una contraseña al monitor.
- No se enumeraron otros usuarios o grupos, no se intentó autenticar una aplicación ante el proveedor y no se modificó Active Directory.
- No hubo SSH, SQL productivo, consultas a DVR ni cambios de red. La consulta de AD es remota y de lectura; no se presenta como una prueba puramente local ni como un inicio de sesión del monitor ya validado.

## Situación del código actual

La autorización de producción se basa en clave principal, grants de equipo DPAPI y sesiones propias. El lector Dev tiene otro grant y rutas limitadas. No se encontró implementación de LDAP/LDAPS, Kerberos/SPNEGO, SAML u OpenID Connect en los módulos de autenticación, ni dependencias de esos protocolos en `package.json`.

La identidad que informa Windows no puede convertirse por sí sola en permiso del backend: enviar un texto como `GRUPOBAUDELET\5200788` desde el frontend sería falsificable. Ubuntu debe verificar una prueba de autenticación válida y asignar únicamente los roles aprobados.

**No ingresar la contraseña de dominio en «Autorización temporal avanzada».** Ese campo actual espera una clave propia del monitor, no valida contraseñas de AD.

## Alternativas técnicas

| Alternativa | Qué permitiría | Requisitos y limitaciones |
|---|---|---|
| **OpenID Connect mediante Entra ID o AD FS existente** | Inicio con la cuenta corporativa en el navegador del sistema y sesiones verificadas por Ubuntu. Puede aplicar MFA/SSO conforme a las políticas corporativas. | Confirmar proveedor y cuenta, registrar cliente/API, aprobar redirects y roles, validar tokens. No está implementada. Es la opción preferida si ya existe ese proveedor. |
| **Integración directa con AD mediante LDAPS** | Validación contra el directorio existente, si no hay proveedor federado utilizable. | Infraestructura debe aprobar endpoint, certificados, red y consulta mínima. Un diseño de usuario/contraseña haría que el backend manejase la contraseña transitoriamente: nunca guardarla ni registrarla; requiere revisión de seguridad y compatibilidad con políticas/MFA. No es equivalente al inicio federado ni se verificó disponibilidad de LDAPS. |
| **Autenticación integrada Windows/Kerberos** | Utilizar la sesión de Windows en equipos corporativos compatibles, reduciendo la introducción de contraseñas. | Requiere servicio/SPN, cliente y backend preparados y política corporativa. El acceso actual por IP necesita atención especial; no se asume que Kerberos funcionará directamente con esa URL. No se propone habilitar NTLM como atajo. |

Microsoft documenta el flujo Authorization Code con PKCE para aplicaciones de escritorio y APIs; el navegador del sistema mantiene el proceso de autenticación separado de la aplicación: [adquisición interactiva de tokens](https://learn.microsoft.com/en-us/entra/identity-platform/scenario-desktop-acquire-token-interactive). AD FS también puede actuar como proveedor de OpenID Connect: [conceptos de AD FS](https://learn.microsoft.com/en-us/windows-server/identity/ad-fs/development/ad-fs-openid-connect-oauth-concepts).

LDAPS protege credenciales y consultas mediante TLS; debe validar correctamente el certificado y nombre del controlador, no desactivar sus verificaciones: [LDAP sobre TLS, Microsoft](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/configure-ldap-signing-certificates).

Microsoft explica que, por defecto, Windows no intenta Kerberos para un nombre de destino que sea una IP; su uso requiere configuración especial del cliente y SPN: [Kerberos sobre IP](https://learn.microsoft.com/en-us/windows-server/security/kerberos/configuring-kerberos-over-ip). No se cambiaron registros de Windows, SPN ni nombres del monitor durante esta investigación.

## Propuesta para el monitor, condicionada al proveedor

1. Mantener el panel y su política de red actuales. Agregar una acción separada **«Ingresar con cuenta corporativa»** para habilitar administración.
2. Si existe un proveedor OIDC aprobado, usar el navegador del sistema y PKCE, con validaciones de state/nonce y retorno registrado. No incrustar un secreto de cliente permanente en el ejecutable ni recolectar la contraseña de dominio en el formulario actual.
3. Ubuntu valida la firma, emisor, audiencia de la API, vigencia y permisos del token de acceso. Un nombre de usuario o un ID token sin autorización para la API no sustituyen esa validación.
4. Definir grupos/roles de lectura y administración con Infraestructura. Pertenecer al dominio no convierte a todos sus usuarios en administradores del monitor. Utilizar identificadores estables y no solo nombres visibles para el vínculo/auditoría.
5. Mantener sesiones de duración limitada, revocación y registro de acciones. Definir el tiempo máximo de propagación de un bloqueo de cuenta o cambio de grupo; no prometer revocación instantánea de cualquier token ya emitido.
6. Mantener el perfil Dev exclusivamente lector, aunque la cuenta corporativa tenga rol administrativo. No trasladar tokens ni sesiones entre producción y desarrollo.
7. Conservar una recuperación administrativa independiente, auditada y custodiada para una caída del proveedor. No depender de una única PC o un único factor de autenticación.

Con este diseño podrías usar otra PC corporativa aprobada y autenticarte con tu identidad personal; no sería necesario migrar el DPAPI de la anterior. La nueva PC seguiría necesitando el cliente correcto, confianza HTTPS y acceso de red autorizado. El cambio de identidad no abre por sí solo el puerto a otras redes.

La decisión previa de usar HTTPS por IP para el monitor puede mantenerse en una integración OIDC si se registran correctamente los clientes, recursos y retornos necesarios. No significa que deba existir un dominio nuevo para el backend. Los endpoints del proveedor utilizarían sus direcciones corporativas ya aprobadas.

## Información pendiente de Infraestructura

Para elegir y ensayar una alternativa hacen falta estos datos, sin contraseñas:

- ¿El usuario `5200788@laplata.com.py` tiene identidad corporativa utilizable en Entra ID o AD FS? La cuenta registrada GLOBALRED, ¿corresponde al mismo entorno y a este usuario, o a otra relación de trabajo?
- ¿Cuál es el proveedor/issuer y el proceso autorizado para registrar una aplicación de escritorio y su API?
- ¿Qué grupo o rol autorizaría administrar La Plata IT Monitor? ¿Quién será el administrador suplente y cómo se recupera el acceso?
- ¿Qué políticas de MFA, equipos permitidos y acceso remoto deben respetarse?
- Si no existe OIDC corporativo: ¿hay LDAPS o un mecanismo Kerberos aprobado disponible para aplicaciones Linux? ¿Qué endpoint, CA y permisos mínimos pueden utilizarse?

No se requiere que el usuario envíe su contraseña, códigos MFA, tokens, claves privadas o archivos DPAPI para contestar estas preguntas.

## Validación necesaria antes de implementar/desplegar

Probar en aislamiento usuario autenticado con/sin rol, token con emisor/audiencia inválidos, vencimiento, cuenta bloqueada y cambios de grupo, revocación, caída del proveedor, recuperación independiente y sesiones en varias PC. Verificar que Dev no obtenga permisos de escritura y que iniciar/cerrar sesión no pause el scheduler ni cambie intervalos. La integración se desplegaría únicamente con autorización y mediante el mecanismo protegido.

No se ejecutaron estas pruebas porque todavía no se implementó una integración ni se confirmó el proveedor corporativo. El diagnóstico sí comprobó pertenencia de la PC al dominio y existencia/estado habilitado del usuario actual.

## Conclusión

**La cuenta de dominio es una base válida para el acceso personal.** Falta confirmar y aprobar el servicio que autenticará esa cuenta y desarrollar el adaptador del monitor; no basta introducir el usuario en el campo actual. Priorizar un proveedor corporativo existente y conservar todos los controles de HTTPS, roles, auditoría y recuperación. No se modificaron autorizaciones, Ubuntu, credenciales ni el piloto 01/03.
