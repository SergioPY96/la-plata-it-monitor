# Diagnóstico de autorización en Tauri Dev

20/11/2026. **Investigación concluida con un bloqueo confirmado en CORS. Sin correcciones ni despliegues.**

## Causa comprobada

Tauri Dev sirve los archivos estáticos con un servidor local cuyo puerto predeterminado es **1430**. Su origen es distinto del cliente compilado: `http://127.0.0.1:1430` frente a `http://tauri.localhost`.

El servidor Ubuntu rechaza el origen Dev con **HTTP 403, `Origen no autorizado.`** La consulta de `/api/inventory/access` no puede completarse desde ese origen. Al faltar autorización CORS en la respuesta, el navegador la presenta al código JavaScript como un fallo de red, sin permitir leer el 403.

El cliente captura el error en el mismo bloque que usa para `admin_restore` y lo pasa a `nativeAdminMessage()`, que lo convierte en el mensaje genérico de autorización. **El mensaje no demuestra que haya fallado DPAPI o el propio comando nativo.**

Cadena reproducida con los módulos reales del frontend:

```text
GET /api/inventory/access desde el origen Dev
→ servidor: HTTP 403 «Origen no autorizado.»
→ navegador: TypeError por CORS
→ createInventoryApi: InventoryApiError, status=0, category=null
→ nativeAdminMessage: «No se pudo recuperar la autorizacion de forma segura…»
```

Esto constituye una causa suficiente y confirmada de que Dev no pueda validar/utilizar la autorización. No demuestra que sea el único problema posible después de corregir CORS.

## Resultados reales

| Comprobación | Resultado |
|---|---|
| curl normal a `/api/health` | Error 35, `CRYPT_E_NO_REVOCATION_CHECK`, `0x80092012`; reproducido. |
| WinHTTP, opciones TLS del cliente, GET `/api/health` | HTTP 200, error Win32 0, flags de fallo TLS 0. |
| WinHTTP, mismas opciones, GET `/api/inventory/access` sin credenciales | HTTP 200; confirma transporte y disponibilidad del endpoint, no autenticación. |
| WinHTTP, comprobación de revocación activada explícitamente para la sonda | HTTP 200; no se utilizaron banderas para ignorar certificados. |
| Origin `http://127.0.0.1:1430`, GET health/access | Ambos HTTP 403: «Origen no autorizado.». |
| Origin `http://127.0.0.1:1431`, GET health/access | Ambos HTTP 403: «Origen no autorizado.». |
| Origin `http://tauri.localhost`, GET health/access | Ambos HTTP 200. |
| Tauri Dev real, frontend diagnóstico aislado | Origen efectivo `http://127.0.0.1:1431`, política de desarrollo activa e IPC disponible. 1430 estaba ocupado por otra ejecución. |
| Módulo real `inventory-api.js` dentro de esa ventana | `InventoryApiError`, status 0, category null; el mapeador genera exactamente el mensaje genérico informado. |

Evidencias: [CORS-ORIGINS.json](CORS-ORIGINS.json), [WINHTTP.json](WINHTTP.json), [TAURI-DEV-CONTEXT.json](TAURI-DEV-CONTEXT.json) y [FRONTEND-ACCESS-ERROR.json](FRONTEND-ACCESS-ERROR.json).

## Código exacto de `admin_restore`: alcance de la comprobación

**No se invocó `admin_restore` con el servidor real.** En la implementación actual esa operación descifra primero `server.dpapi` y `authorization.dpapi`, después envía POST `/api/admin/sessions`, y ante un rechazo puede eliminar la autorización local. Repetirla habría incumplido las restricciones de no descifrar archivos DPAPI, no modificar autorizaciones y no efectuar escrituras administrativas.

Se comprobó el IPC con una entrada deliberadamente inválida (`http://invalid.example`). El comando devolvió **`INVALID_SERVER`**, antes de ejecutar `folder()`, `bound()` o DPAPI. Ese código es **de la sonda**, no el código del incidente original; confirma que la ventana Dev alcanza el comando nativo y supera la validación de contexto.

Por tanto, el rechazo original de una restauración autenticada permanece sin capturar. En cambio, el error de `/inventory/access` y su ocultamiento en la interfaz están reproducidos sin credenciales. No se atribuye falsamente el fallo al descifrado ni se afirma que la autorización guardada esté vigente.

## Perfil local y DPAPI

El archivo original `desktop/src-tauri/tauri.conf.json` conserva `com.laplata.itmonitor`; no hay otro archivo `tauri.*.json` en esa carpeta. La ruta esperada por `app_local_data_dir()` y `folder()` es:

```text
%LOCALAPPDATA%\com.laplata.itmonitor\administration
```

En esa carpeta existen `server.dpapi` y `authorization.dpapi`, pertenecientes al usuario Windows actual. Se revisaron **solo nombre, tamaño, propietario y fecha de escritura**, sin leer sus contenidos. La presencia de los archivos no permite confirmar la vinculación cifrada al servidor ni su vigencia.

Dev conserva la identidad de producción: no debe suponerse un perfil de autorización independiente por estar en modo desarrollo. El perfil WebView2 temporal utilizado para la sonda aisló únicamente el almacenamiento del navegador; no se presentó como un cambio de identidad nativa. La sonda se diseñó para no acceder a DPAPI.

La primera compilación diagnóstica encontró el ejecutable debug bloqueado por una aplicación abierta. No se forzó su reemplazo ni se cerró esa aplicación. Se recompiló la sonda en otro directorio de salida y se cerró exclusivamente su ventana al terminar.

## Revocación del certificado

El certificado público observado vence el **02/02/2027 19:39:26 UTC**. No incluye las extensiones CRL Distribution Points ni Authority Information Access. Su SHA-256 está registrado en `WINHTTP.json`; no se obtuvo ninguna clave privada.

La ausencia de información de revocación concuerda con el error de curl/Schannel. No implica que el certificado esté revocado ni demuestra un error de WinHTTP: la sonda WinHTTP completó TLS, incluso al habilitar la comprobación de revocación. No se ha demostrado una comprobación de revocación efectiva contra un servicio CRL/OCSP existente.

`--ssl-revoke-best-effort` relaja específicamente el tratamiento de información de revocación faltante o inaccesible; no se recomienda trasladarlo como solución al cliente. Documentación: [curl](https://curl.se/docs/manpage.html#--ssl-revoke-best-effort). Microsoft documenta cómo [habilitar la comprobación en WinHTTP](https://learn.microsoft.com/en-us/windows/win32/winhttp/option-flags) y distinguir los [flags de fallo TLS](https://learn.microsoft.com/en-us/windows/win32/api/winhttp/nc-winhttp-winhttp_status_callback).

El HTTP 404 de `/` solo indica que esa ruta no existe en Express. Para comprobar el backend debe usarse `/api/health`.

## Problema de diagnóstico del frontend

`frontend/js/inventory-app.js` mezcla en un mismo `try/catch`:

1. La restauración nativa.
2. La validación del formato de la sesión.
3. La consulta fetch de `/inventory/access`.
4. La comprobación de permisos recibidos.

`frontend/js/admin-native.js` no reconoce varios códigos nativos y tampoco distingue un `InventoryApiError`. Se probaron tres casos aislados, todos aprobados: mensajes distintos para errores conocidos; pérdida de códigos nativos no mapeados; y conversión de errores de inventario 0/403/503 al mensaje genérico.

No se modificó esa lógica. Para un futuro diagnóstico de desarrollo se propone mostrar campos seguros separados:

```text
Etapa: inventory_access
Origen de la ventana: http://127.0.0.1:1430
Clase: InventoryApiError
HTTP visible para JavaScript: no disponible (status 0)
Motivo comprobado: origen rechazado por CORS, HTTP 403 en sonda
```

Para fallos nativos, conservar únicamente un código conocido, etapa WinHTTP, número Win32 y flags TLS. No imprimir argumentos IPC, tokens, respuestas de emisión de sesiones, cuerpos autenticados ni contenidos DPAPI. Ejemplo de diagnóstico aislado: [DIAGNOSTICO.png](DIAGNOSTICO.png).

## Solución propuesta, sin aplicar

1. Fijar y verificar el puerto Dev efectivo. El CLI instalado ofrece `--port` y usa 1430 por defecto; no aceptar silenciosamente un puerto alternativo sin revisar el origen permitido.
2. Si se autoriza conectar Dev directamente a ese backend, aprobar **solo su origen exacto** y el equipo autorizado en la configuración CORS existente. No agregar comodines ni desactivar CORS. Esto requiere una revisión posterior del servidor; no se realizó.
3. Separar los errores de restauración y de `/inventory/access` y conservar el código técnico seguro únicamente en desarrollo. No inferir TLS, DPAPI o autenticación a partir de un mensaje genérico.
4. Mantener la validación completa de HTTPS. Revisar con la PKI interna la emisión y publicación de información CRL/OCSP; no utilizar excepciones de certificados para resolver CORS.
5. Para desarrollo continuo, preferir una identidad y autorización propias del cliente de pruebas. No copiar los archivos DPAPI de producción ni reutilizarlos bajo otro identificador.
6. Solo después de resolver el origen y aprobar el alcance de una prueba autenticada correspondería comprobar la restauración real y su renovación. Esa prueba no forma parte de esta investigación restringida.

No se modificaron fuentes operativas, configuración original Tauri, archivos DPAPI, permisos, certificados de confianza, Ubuntu ni autorizaciones. No se ejecutaron diagnósticos DVR ni operaciones administrativas de escritura y no se desplegó nada.
