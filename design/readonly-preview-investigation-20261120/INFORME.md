# Entorno visual de pruebas — investigación de seguridad

20/11/2026. **Bloqueo comprobado: no se creó un cliente ni un acceso directo PRUEBAS con autorización administrativa. Producción permanece intacta.**

## Conclusión

El aislamiento de dos aplicaciones Windows es viable mediante identificador Tauri, carpetas y perfil WebView2 separados. Sin embargo, los mecanismos de autorización actuales no permiten dar acceso a todas las vistas solicitadas con una credencial limitada a lectura. La sesión administrativa que exige Alertas también autoriza escrituras y diagnósticos. No es suficiente cambiar el nombre del ejecutable, ocultar botones o añadir un interruptor JavaScript.

Se respetó la condición de investigar antes de implementar y no modificar el backend si no puede garantizarse la restricción con los mecanismos actuales. No se generó un segundo acceso directo que pudiera interpretarse como seguro sin serlo.

## Comprobación real sin credenciales

Se hicieron siete solicitudes **GET**, con validación HTTPS normal, sin autenticación, cabeceras administrativas, sesiones nuevas ni acceso directo a PostgreSQL. No se ejecutaron POST/PATCH/DELETE contra Ubuntu.

| Consulta | HTTP | Resultado |
|---|---:|---|
| `/api/health` | 200 | Servidor disponible. |
| `/api/branches` | 200 | Listado general disponible. |
| `/api/inventory/access` | 200 | `dashboard_read_enabled=true`, `authenticated=false`. |
| `/api/dashboard?limit=1&offset=0` | 200 | Panel permitido para este equipo autorizado. |
| `/api/incidents/overview` | 401 | Alertas requiere autorización administrativa. |
| `/api/inventory/dvr-overview?limit=1&offset=0` | 401 | Administración/resumen DVR requiere autorización administrativa. |
| `/api/devices/5/diagnostic-overview` | 401 | Detalle guardado protegido requiere autorización administrativa. |

Evidencia: [UNAUTHENTICATED-GET.json](UNAUTHENTICATED-GET.json). Los resultados corresponden al servidor real en el momento de la revisión; no se interpretó una respuesta 401 como falta de datos.

## Causa técnica

1. `backend/src/inventory/admin.js`: `authorized()` valida una sesión y devuelve autorización administrativa, sin distinguir método, rol o alcance de lectura. `require()` es el control utilizado tanto por consultas protegidas como por modificaciones.
2. `backend/src/inventory/authorizations.js`: las autorizaciones y sesiones no incluyen un rol de lector; `verifySession()` devuelve un booleano. `enroll()` rechaza campos de alcance no previstos. No existe un parámetro que el cliente pueda activar para reducir permisos de forma validada por el servidor.
3. `deployment/linux/production-6528/client-access.cjs`: la política de lectura existente para equipos aprobados cubre `/dashboard` y `/dashboard/branches/:number/devices`; no cubre las consultas de Alertas o el diagnóstico guardado. Las respuestas reales concuerdan con esa política.
4. `frontend/js/inventory-api.js`: es un cliente general que admite métodos de escritura. Deshabilitar formularios no impide llamar esa API con una sesión válida.
5. `desktop/src-tauri/src/admin_auth.rs`: el componente nativo recupera una sesión administrativa y entrega `session_token` al renderer. Una copia del cliente con la misma autorización no constituye una frontera de lectura.
6. La configuración Tauri actual usa `com.laplata.itmonitor`. Renombrar el `.exe` no cambia ese identificador ni garantiza otro perfil de datos. Además, el aprovisionamiento nativo puede buscar la clave administrativa en Documentos: esa búsqueda no debe copiarse automáticamente a la aplicación PRUEBAS.

DPAPI protege secretos en reposo; no convierte una sesión administrativa en una sesión de lectura. CORS y CSP tampoco representan permisos por operación sobre una credencial administrativa reutilizada.

## Pruebas aisladas

`authorization.test.cjs` ejecutó cuatro pruebas aprobadas, con credenciales ficticias y sin servidor/base/DVR real:

| Prueba | Resultado |
|---|---|
| Mismo guard administrativo con GET y operaciones POST/PATCH | La misma sesión simulada supera el guard para lecturas y modificaciones. Solo se invoca el callback ficticio de autorización, no servicios de escritura. |
| Política de lectura por equipo | Permite Panel y equipos del Panel; no permite Alertas, resumen DVR o diagnóstico guardado sin credenciales. |
| Intento de registrar un alcance de lectura | El contrato actual rechaza `scope: 'read'` antes de acceder a la base. |
| Cliente API con botones fuera de uso | El transporte actual puede construir PATCH autenticado; la prueba utiliza un fetch simulado, sin tráfico. |

Repetición local:

```powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor'
node --test design/readonly-preview-investigation-20261120/authorization.test.cjs
```

Registro: [tests.log](tests.log). No se probó una escritura real en producción para demostrar esta limitación.

## Condiciones para una implementación segura posterior

La opción recomendada es una autorización de **lector** que el servidor valide para todos los endpoints de consulta necesarios, rechazando modificaciones, diagnósticos manuales, confirmaciones de lectura de notificaciones y acciones administrativas antes de ejecutar sus servicios. No se propone habilitar lecturas indiscriminadas ni reducir las protecciones actuales. Esa opción requiere un cambio de alcance expresamente revisado: **no se realizó en esta tarea**.

Una alternativa sin modificar Ubuntu es desarrollar una frontera nativa específica: lista cerrada de consultas GET con validación de rutas/parámetros, credenciales que nunca lleguen al renderer, conexión directa del WebView a la API bloqueada y comandos de administración ausentes. Sería un componente de seguridad nuevo, no una opción ya disponible en el cliente. Necesita diseño y pruebas propias de evasión, IPC, redirecciones, renovación y exposición de tokens antes de poder declararse confiable. No se sustituyó la garantía solicitada por un filtro JavaScript.

Con una frontera de permisos resuelta, el paquete PRUEBAS deberá tener:

- Identificador Tauri distinto, por ejemplo `com.laplata.itmonitor.preview`, perfil WebView2 y almacenamiento propios.
- Credencial/autorización propia limitada; nunca copiar las de producción ni acceder a su carpeta de administración o clave en Documentos.
- Nombre/título «La Plata IT Monitor — PRUEBAS» e indicador permanente «SOLO LECTURA».
- Ejecutables versionados y un acceso directo exclusivo, con manifiesto SHA-256 y reversión de su destino.
- Lista completa de lecturas permitidas para Panel, Sucursales, Dispositivos, cámaras e incidencias; los GET con efectos secundarios también deben excluirse.
- Tratamiento explícito de las operaciones de sesión/auditoría de seguridad, diferenciadas de escrituras de negocio; la renovación actual registra sesiones en el servidor.

## Estado de las validaciones solicitadas

| Validación | Estado |
|---|---|
| Restricción de escritura con mecanismos actuales | **No satisfecha** para todas las pantallas; bloqueo previo a implementación. |
| Lecturas reales | Comprobadas las permitidas y los rechazos indicados. |
| HTTPS | Consultas realizadas sin excepciones de certificado. |
| Producción intacta | Enlace y ejecutable comprobados por hash antes/después. |
| Segundo ejecutable/acceso directo | No creados por el bloqueo de permisos. |
| Dos aplicaciones simultáneas aisladas | Pendiente; no se presenta como validado. |
| Renovación y desconexión del nuevo cliente | Pendiente; no existe todavía una autorización/cliente de lectura completos. |
| Prueba de PRUEBAS en Tauri real | Pendiente de resolver la frontera de seguridad; no se reutilizó el candidato visual anterior como si fuera de lectura. |

No se modificaron el código operativo, Ubuntu, PostgreSQL, DVR, intervalos, reglas de incidencias ni el monitoreo. Solo se crearon este informe, pruebas aisladas y evidencia de la investigación en esta carpeta.
