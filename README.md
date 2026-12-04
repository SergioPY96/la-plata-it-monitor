> Repositorio de código fuente. La rama `preparacion-autenticacion` contiene trabajo de desarrollo y no autoriza despliegues de producción. Ver [guía del repositorio](REPOSITORIO.md) para configuración y archivos excluidos.

Actualizacion 06/11/2026: registro de DVR01 desde Windows confirmado y diagnosticable, sin activar su monitoreo. Usar artifacts/LaPlataITMonitor-6529-registro.exe. [Informe de correccion](deployment/linux/production-6529/vpn-discovery/INFORME.md).

# La Plata IT Monitor

Estado 6.5.29: piloto DVR65 por VPN validado realmente y con ISAPI automatico cada 15 minutos; HDD normal y 4 canales con señal en la comprobacion de las 16:22:39 del 05/11/2026. Grabaciones manuales encontradas en los 4 canales en 24 horas. Eventos, grabaciones automaticas y deteccion de huecos siguen pendientes. Ver [informe](deployment/linux/production-6529/INFORME.md) y [operacion actual](deployment/linux/production-6529/vpn/OPERACION.md).

Estado 6.5.28: autorización administrativa recuperada automáticamente mediante DPAPI, con vencimiento y revocación del servidor. DVR y computadora de la sucursal 65 monitoreados por TCP cada 15 minutos; ISAPI sigue condicionado a transporte seguro. Ver [informe y pruebas](deployment/linux/production-6528/INFORME.md) y [operación sin portapapeles](deployment/linux/production-6528/OPERACION.md).


Sistema independiente de monitoreo de equipos de La Plata. Las etapas anteriores conservan el backend, PostgreSQL, el cliente Windows y el inventario. La etapa 5 añade diagnósticos manuales Hikvision ISAPI ejecutados exclusivamente en el servidor.
No tiene conexion ni dependencias con el sistema de tickets.

## Señal de cámaras Hikvision — etapa 5.2

El parser del endpoint antiguo `/ISAPI/System/Video/inputs/channels` reconoce una
lista explícita de valores `resDesc`. Inicialmente incluye **HD720P25 y HD720P30**,
confirmados en el reporte operativo de esta etapa. Se normalizan mayúsculas y
espacios de borde; no se aceptan prefijos abiertos, texto arbitrario o resoluciones
que no se hayan validado para este campo. Nuevos formatos requieren evidencia del
endpoint y una prueba antes de ampliar `legacySignalFormats`.

| Evidencia en resDesc | Estado guardado | Texto del diagnóstico | Grabación |
| --- | --- | --- | --- |
| HD720P25 / HD720P30 | signal_present | Con señal | No informado |
| NO VIDEO | no_video | Sin señal | No informado |
| Ausente, vacío o desconocido | unverified | Sin verificar | No informado |

Una resolución aceptada confirma señal de entrada, no escritura de video en el HDD.
El parser legacy conserva `record:null`, incluso si aparecen campos de configuración
parecidos a grabación en ese payload. No utiliza `enabled`, eventos `inactive` ni
cualquier texto distinto de NO VIDEO como evidencia positiva.

`chanStatus` moderno conserva sus estados y su interpretación de `online`, `signal`
y `record`. Su estado `normal` se presenta como Con señal en la columna de señal;
la grabación muestra Sí/No solamente para `record=1/0`, y No informado si falta
evidencia. Los estados Normal del DVR y del HDD conservan su significado anterior.
La corrección HDD de etapa 5.1 y sus límites de consulta permanecen intactos.

El diagnóstico muestra un resumen **observado y fechado**, por ejemplo:
«Con señal: 3 · Sin señal: 1 · Sin verificar: 0». Cuenta los canales incluidos en
esa comprobación, sin asumir una capacidad fija de cuatro. Los estados de conexión
u otros valores que no confirman señal se cuentan como sin verificar; su detalle
conserva la categoría correspondiente. Las fechas y la etiqueta Histórico se
mantienen. No se presentan estas observaciones como monitoreo en vivo.
El inventario puede mostrar `Histórico: Con señal` con su fecha, mientras que
`current_state` continúa siendo `unverified` y `observation_is_current:false`.

### Persistencia y aplicación

La nueva migración **004_channel_signal_present.sql** amplía únicamente el CHECK de
`dvr_channels.video_state`. Conserva `normal` para firmware moderno y datos previos,
y agrega `signal_present`. No contiene UPDATE/DELETE ni transforma resultados
históricos. La restricción de fecha existente sigue exigiendo `last_checked_at`
para cualquier estado verificado, incluido signal_present.

Las verificaciones nuevas guardan ese estado tanto en la observación del canal
como en `checks.details`. Los checks por canal usan `status:ok` para señal presente
(sin afirmar grabación) y conservan explícitamente `record:null` cuando no hay dato.
Los resultados anteriores no se reclasifican ni se vuelven a interpretar a partir
de resoluciones que no se hubiesen guardado en su momento.

La migración se creó y se validó en esquemas temporales; **no se aplicó mediante
esta entrega a la base del proyecto**. Antes de cargar el backend nuevo:

```powershell
# Detener el backend en su terminal configurada, sin cambiar sus variables externas.
npm run db:migrate
npm start
# Cerrar la ventana Tauri anterior y recompilar el cliente desde otra terminal:
npm run desktop:dev
```

El migrador solo ejecuta SQL y no realiza consultas ISAPI. No es necesario cambiar
credenciales, destinos autorizados o `.env`. La instalación no ejecuta diagnósticos.
Cualquier comprobación real posterior sigue requiriendo la acción administrativa
explícita Verificar ahora; no se efectuó como parte de esta etapa.

### Archivos y pruebas de etapa 5.2

Creados:

- `database/migrations/004_channel_signal_present.sql`.
- `backend/test/hikvision-signal.test.js` y `backend/test/signals.integration.test.js`.

Modificados:

- `backend/src/adapters/recorders/hikvision/parse.js`: lista explícita y señal independiente.
- `backend/src/diagnostics/service.js`: persistencia del estado y de la evidencia de grabación.
- `frontend/index.html`, `frontend/js/diagnostics-app.js` y `frontend/js/inventory-app.js`.
- `backend/test/diagnostics.integration.test.js` y `backend/test/inventory.integration.test.js`: incluyen la migración nueva en sus esquemas temporales.
- `desktop/test/diagnostics.test.js` y `desktop/test/inventory.test.js`.
- `README.md`.

Resultados: **82 pruebas backend y 55 frontend aprobadas, sin omisiones**, con las
integraciones PostgreSQL habilitadas. Se comprobó la migración contra filas y fechas
anteriores, la persistencia de señal y record null, una respuesta posterior incompleta,
la conservación del historial, la compatibilidad moderna y las regresiones HDD.
Una prueba completa adicional en Edge recorrió HTTPS → Express → PostgreSQL temporal
→ simuladores ISAPI en 127.0.0.1. Mostró 3/1/0 y grabación No informado para el F1;
conservó el diagnóstico moderno, el HDD lleno, los errores de autenticación y el
historial. No hubo solicitudes a las IP de los equipos.

```powershell
$env:TEST_POSTGRES = '1'
$env:TEST_INVENTORY_POSTGRES = '1'
$env:TEST_DIAGNOSTICS_POSTGRES = '1'
npm test
npm run desktop:test
```

Las pruebas SQL crean y eliminan únicamente esquemas temporales de nombre aleatorio;
las de ISAPI usan respuestas sintéticas o servidores locales de simulación. La UI
nueva se comprobó en Edge y con JSDOM; no se recompiló ni se reabrió la ventana
Tauri existente en esta etapa. No se modifican .env, credenciales reales ni las
migraciones 001/002/003. No se activa monitoreo periódico ni se realiza push.

## Corrección HDD Hikvision — etapa 5.1

Se reprodujo con respuestas sintéticas la causa en el código: `storage()` rechazaba
raíces distintas de `Storage`/`HDStatus`; `runHikvisionDiagnostic()` intentaba otra
consulta solo ante `unsupported` y convertía `invalid_response` en HDD `Error`.
Un formato no interpretado no constituye evidencia de daño del disco.
No se capturó ni consultó la respuesta del DVR real en esta corrección; su raíz
concreta no está confirmada por esta entrega.

Ahora se valida explícitamente la estructura antes de extraer discos:

- `Storage.hddList.hdd` y `storage.hddList.hdd`.
- `hddList.hdd` y el alias `HDDList.hdd` solicitado para compatibilidad.
- `HDStatus[]`, con identificador `hdNo`, conservando el soporte previo JSON.

Se aceptan XML con namespaces y JSON con disco único o lista donde corresponde.
No se buscan nodos `hdd` recursivamente: un evento, una capacidad o una raíz
inesperada no son una respuesta de salud HDD. Raíces ambiguas, tipos incorrectos,
IDs ausentes/repetidos y listas excesivas se rechazan de forma controlada.
Listas vacías y estados ausentes/no interpretados quedan sin verificar.

La [guía RaCM de Hikvision, sección 20](https://usermanual.wiki/Pdf/HikVision20IP20Surveillance20API20RaCM20Part20User20Guide.1552796388.pdf)
(copia del documento del fabricante) documenta `storage.hddList.hdd`, la raíz
`hddList` y GET `/ISAPI/ContentMgmt/Storage/hdd`. `Storage` conserva la compatibilidad
anterior; `HDDList` es un alias explícito solicitado y cubierto con muestras
sintéticas de la misma estructura, sin atribuirlo a un firmware real no observado.
No se agregan variantes arbitrarias ni equivalencias numéricas de salud.

Las consultas se realizan en este orden, como máximo una vez por endpoint lógico,
respetando los límites existentes de tiempo, tamaño y autorización:

1. `/ISAPI/ContentMgmt/Storage`.
2. `/ISAPI/ContentMgmt/Storage/hdd`.
3. `/ISAPI/System/workingstatus/hdStatus?format=json`.

Solo se continúa ante incompatibilidad, formato no reconocido o una respuesta sin
evidencia interpretable de salud. Una respuesta normal o con falla explícita detiene
la secuencia. Un fallo de red, timeout, TLS, autenticación o error HTTP del equipo
detiene las alternativas; no se repiten credenciales contra otros endpoints.
Las operaciones de escritura, SMART/start y format siguen fuera de la lista permitida.

| Evidencia | Resultado HDD |
| --- | --- |
| Todos los discos tienen estado explícito `ok` o `normal` | Normal |
| Algún disco informa `error`, `abnormal` o `smartFailed` | Error informado por el disco |
| Vacío, incompatibilidad, formato/estado desconocido, `unformatted`, `idle`, `offline`, etc. | No disponible / Sin verificar |
| Red, timeout, TLS o autenticación | Salud sin verificar; categoría específica y `error_type: communication` |
| Error de consulta HTTP del equipo | Salud sin verificar; `error_type: query` |

Un error informado por el equipo no certifica por sí solo una avería mecánica.
`freeSpace=0` no interviene en la clasificación de salud. Un formato inválido no
hace aparecer un defecto de HDD ni borra una pérdida de video comprobada. Si una
alternativa recupera información válida, el diagnóstico general no queda marcado
como error por un intento previo de formato inválido. Si solo falta información
HDD, queda parcial; si el canal 04 informa NO VIDEO, ese resultado se conserva.
Todos los intentos mantienen inicio, fin, duración y categoría en el resultado.

El servicio de persistencia, tablas, migraciones, credenciales, `.env` y frontend
permanecen sin cambios. Los registros históricos no se recalculan ni se reescriben.
La corrección se aplica a diagnósticos nuevos después de recargar el backend, no a
resultados anteriores ya guardados. No se ejecutó ninguna consulta real ni migración.

Archivos modificados: `backend/src/adapters/recorders/hikvision/transport.js`,
`parse.js`, `index.js` y este `README.md`. Se agregó
`backend/test/hikvision-storage.test.js` con XML/JSON simulados, raíces antiguas,
almacenamiento vacío, fallas explícitas, formatos inválidos, alternativas acotadas,
errores de comunicación, fechas, conservación de resultados y regresión NO VIDEO 04.

Resultado: **53 pruebas backend aprobadas y 3 integraciones PostgreSQL optativas omitidas**, más **50 pruebas frontend aprobadas**. Las 13 pruebas nuevas de almacenamiento pasaron; previamente reprodujeron los defectos contra el código anterior. La regresión nativa adicional se intentó, pero Cargo no pudo reemplazar el ejecutable abierto (Acceso denegado, error 5). Esa comprobación quedó bloqueada por el proceso en uso; no se modificó código nativo ni frontend. Para repetirla, cerrar primero la ventana anterior.

Se verificó por SHA-256 que .env, las migraciones 001/002/003, el servicio de persistencia y el frontend de diagnósticos siguen intactos. No se ejecutaron consultas contra DVR ni operaciones PostgreSQL, ni se cambiaron credenciales o se hizo push.

Para repetir las suites sin escribir en PostgreSQL:

```powershell
$env:TEST_POSTGRES = '0'
$env:TEST_INVENTORY_POSTGRES = '0'
$env:TEST_DIAGNOSTICS_POSTGRES = '0'
npm test
npm run desktop:test
# Regresión nativa optativa: solo consulta API/inventario, no ejecuta ISAPI.
npm --prefix desktop run test:native
```

Las tres integraciones PostgreSQL optativas no se habilitan en esta etapa; dos
crean y escriben esquemas temporales. Al aplicar la corrección, reiniciar únicamente
el backend desde la terminal que conserva su configuración externa. No configurar
credenciales nuevas ni repetir automáticamente diagnósticos reales.

## Diagnóstico manual Hikvision ISAPI — etapa 5

El detalle del DVR incorpora **Verificar ahora** y **Ver historial**, disponibles
para una sesión administrativa autorizada. La aplicación solo habla con la API;
el backend realiza las consultas ISAPI. Abrir la aplicación, seleccionar un DVR,
consultar historial o iniciar el servidor no ejecuta diagnósticos. Las sucursales
35 y 65 pueden permanecer deshabilitadas para monitoreo periódico.

Se reutilizan `devices`, `device_credentials`, `dvr_channels` y `checks`.
**No hay migraciones nuevas.** No se modifican las migraciones existentes.
No se agregan tareas periódicas, alertas, escaneos, descubrimiento ni consultas masivas.

### Contrato y resultados

| Método | Ruta | Acción administrativa |
| --- | --- | --- |
| POST | `/api/devices/:id/credentials` | Cifrar/configurar `{username,password}`; responde únicamente `{configured:true}` |
| POST | `/api/devices/:id/diagnostics` | Ejecutar un solo diagnóstico con `{"confirm":"RUN_MANUAL_ISAPI"}` |
| GET | `/api/devices/:id/checks?limit=20&offset=0` | Historial paginado de diagnósticos manuales; máximo 100 por página |

Las tres rutas requieren la autorización administrativa de etapa 4, incluso el
historial. No aceptan URLs o destinos elegidos por el cliente. La edición del
inventario conserva sus rutas y validaciones. Los errores son controlados y no
incluyen cuerpos ISAPI, cabeceras de autenticación, contraseñas, SQL ni rutas internas.

Cada ejecución crea un registro `manual_isapi` en `checks`, con inicio, fin,
duración y resultado normalizado. Se agregan registros `isapi_endpoint` para cada
endpoint intentado e `isapi_channel` para cada canal registrado. Sus `details`
incluyen `parent_check_id` para asociarlos al diagnóstico, sin almacenar respuestas
crudas. Un registro terminado nunca es reemplazado por una comprobación posterior.
Solo el registro en curso de esa ejecución se completa al finalizar.

El último estado observado se actualiza en el DVR y en los canales registrados,
con su fecha. Un fallo posterior deja los canales sin verificar; no mantiene un
«Normal» anterior como si fuera actual. Los resultados previos permanecen en
`checks`. No se crean cámaras o canales automáticamente ni se cambian sus nombres,
asociaciones, capacidad declarada o habilitación. Las capacidades ISAPI observadas
se guardan en `devices.capabilities.isapi`, fechadas, y se detectan nuevamente en
cada verificación; no se presume un firmware por modelo.

La interfaz diferencia Normal, Sin video, Sin conexión, Error y No disponible /
Sin verificar. Todos son resultados **observados a una fecha**, no monitoreo en
vivo. El historial se identifica como Histórico. La antigüedad se calcula al mostrar
el resultado; no hay refresco periódico. Un cambio de IP, protocolo o puerto hace
que los resultados anteriores se indiquen como pertenecientes a otra configuración.
Si cambia el destino durante una consulta, no se aplican sus observaciones al nuevo.
Una ejecución sin finalizar durante más de un minuto se muestra como interrumpida,
sin inventar un resultado. Cerrar la ventana no convierte una operación ya aceptada
por el backend en una tarea periódica: termina esa única ejecución o su plazo.

### Compatibilidad y límites de interpretación

- Se consulta `GET /ISAPI/System/deviceInfo` para comprobar una respuesta válida.
  La autenticación solo se confirma si el desafío de autenticación fue satisfecho;
  una respuesta anónima no se presenta como prueba de autenticación.
- Se intenta `GET /ISAPI/System/workingstatus/chanStatus?format=json`.
  Ante incompatibilidad comprobada se usa
  `GET /ISAPI/System/Video/inputs/channels`, incluida la alternativa del F1.
  HTTP 404/405/501 y `ResponseStatus` con `notSupport`, `notSupported` o
  `methodNotAllowed` son incompatibilidad, no desconexión del DVR.
- En JSON `ChanStatus`, la guía Hikvision define `online`: 0 offline, 1 online;
  `record`: 0 no graba, 1 graba; `signal`: 0 normal, 1 pérdida de señal.
  Grabación y video se muestran por separado. `online=0` con señal aparentemente
  normal no confirma video; datos desconocidos o un canal deshabilitado quedan
  sin verificar. Se admiten canales superiores al número 4.
- En la alternativa XML, resDesc=NO VIDEO indica pérdida y los valores
  HD720P25/HD720P30 confirmados indican signal_present. La grabación queda
  sin informar; otros formatos, enabled e inactive no prueban señal. Ver etapa 5.2.
  No se precarga como actual el antecedente histórico del canal 04.
- Para HDD se consulta Storage, luego Storage/hdd y finalmente hdStatus, con
  alternativas acotadas ante incompatibilidad, formato inválido o falta de evidencia.
  Solo estados explícitos ok/normal indican normalidad; error/abnormal/smartFailed
  indican falla informada. Otros estados y respuestas inválidas quedan sin verificar,
  separados de errores de comunicación. Ver la corrección de etapa 5.1 arriba.
- Las cámaras se diagnostican mediante los canales del DVR. La ausencia de una
  asociación de inventario no implica que exista o falte una cámara física.

Referencia de los campos y endpoints: [guía ISAPI de Hikvision, secciones 6.3 y
16.1.27](https://raw.githubusercontent.com/loozhengyuan/hikvision-sdk/master/resources/isapi.pdf)
(copia del documento del fabricante). Las muestras de las pruebas son sintéticas;
no son capturas ni una certificación contra los dos equipos reales.

### Destinos autorizados y seguridad de transporte

`ISAPI_ALLOWED_TARGETS` es una lista JSON **del entorno del servidor**, independiente
del inventario y no editable desde la API. Cada entrada exige `device_id`, `ip`,
`protocol` y `port` exactos. La IP registrada debe ser IPv4 literal; no se admiten
DNS, URLs, loopback, rangos de enlace local o multicast. No hay CIDR, comodines ni
descubrimiento. Registrar o editar un equipo no autoriza automáticamente su destino.
DVR/NVR deben estar registrados con fabricante Hikvision y puerto/protocolo conocidos.
Los pilotos conservan esos campos desconocidos hasta que un administrador los confirme.

El transporte solo admite los seis GET definidos arriba. No sigue redirecciones,
no usa proxies de entorno ni resuelve nombres de host. Prefiere la configuración
HTTPS confirmada por el operador, con validación TLS siempre activa. Una entrada
HTTPS puede incluir `ca_file` con una CA privada confiable del servidor; el
certificado debe ser válido para la IP. No se desactiva globalmente TLS ni se hace
fallback automático de HTTPS a HTTP.

HTTP requiere `allow_insecure_http:true` en la entrada autorizada y protocolo HTTP
explícito en el inventario. Usarlo solo si el firmware no ofrece HTTPS confiable y
en una red interna controlada: Digest no cifra las respuestas ni da confidencialidad
a los datos y sigue expuesto a intermediarios/ataques fuera de línea. No se permite
Basic sobre HTTP; Basic solo se admite con HTTPS validado. Digest admite MD5,
SHA-256 y variantes sess, con qop auth o el modo legado sin qop. No hay reintentos
ilimitados ante errores de autenticación, para reducir el riesgo de bloquear cuentas.

El plazo es de 4 s por solicitud y 20 s para el conjunto ISAPI. Cada respuesta tiene
un máximo de 256 KiB; se rechazan DTD/entidades y estructuras excesivas. Se permiten
hasta dos verificaciones simultáneas globales, con bloqueos PostgreSQL entre
instancias, y una por dispositivo. Los rechazos 409/429 no encolan otra verificación.
La aplicación espera hasta 30 s por la API; si pierde esa respuesta, consultar el
historial antes de repetir. La configuración de credenciales también se bloquea
si ese equipo está siendo verificado.

### Preparación segura para la primera verificación real (NO ejecutada)

Realizar estos pasos posteriormente en una terminal privada del servidor, sin
transcripción de consola ni grabación de cuerpos HTTP. No poner secretos en
comandos literales, archivos del proyecto, repositorios, URLs o el ejecutable.

1. Instalar la dependencia agregada y verificar las migraciones existentes:

   ```powershell
   npm ci
   npm run db:check
   ```

2. Preparar una clave AES aleatoria de **32 bytes binarios**, en un directorio
   privado FUERA del proyecto y de PostgreSQL. No reemplazar una clave existente.
   Por ejemplo, elegir una ruta privada existente y generar el archivo una sola vez:

   ```powershell
   $keyFile = Read-Host 'Ruta absoluta externa para la nueva clave AES'
   if (Test-Path -LiteralPath $keyFile) { throw 'La clave ya existe; no reemplazar' }
   $keyBytes = New-Object byte[] 32
   $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
   try {
     $rng.GetBytes($keyBytes)
     [IO.File]::WriteAllBytes($keyFile, $keyBytes)
   } finally {
     [Array]::Clear($keyBytes, 0, $keyBytes.Length)
     $rng.Dispose()
   }
   $env:ISAPI_CREDENTIAL_KEY_FILE = $keyFile
   ```

   Restringir las ACL **del directorio antes de crear la clave** y del archivo a la
   cuenta del servicio y administradores autorizados. Mantener copia de seguridad
   separada y restringida. El backend rechaza una clave ubicada dentro del proyecto
   o con longitud distinta de 32 bytes. PostgreSQL solo conserva ciphertext, nonce,
   tag GCM y referencia de clave. La autenticidad del cifrado se vincula al ID, IP,
   protocolo y puerto; cambiar el destino exige configurar las credenciales otra vez.
   Esta etapa usa una sola clave externa; rotarla requiere reconfigurar/cifrar las
   credenciales con la nueva clave antes de retirar definitivamente la anterior.

3. Consultar el inventario, confirmar el puerto/protocolo real por la documentación
   o configuración ya conocida del equipo y registrar esos datos mediante el
   formulario administrativo o `PATCH /api/devices/:id`. No se detectan puertos ni
   se intenta conectividad para completar estos datos. En el proceso servidor,
   configurar la lista exacta, sustituyendo TODOS los marcadores antes de usarla:

   ```text
   ISAPI_ALLOWED_TARGETS=[{"device_id":"ID_REAL","ip":"IP_REGISTRADA","protocol":"https","port":PUERTO_CONFIRMADO,"ca_file":"RUTA_CA_PRIVADA_SI_CORRESPONDE"}]
   ```

   Quitar `ca_file` cuando la confianza estándar sea suficiente. Si se confirmó que
   HTTP es inevitable, elegir `protocol:"http"`, su puerto conocido y añadir
   `allow_insecure_http:true`. No utilizar el ejemplo como dato de conexión literal.
   Permitir solo el equipo que vaya a probarse inicialmente; luego podrá agregarse
   el otro. No configurar IP/puerto por defecto ni habilitar las sucursales.

4. Configurar `INVENTORY_ADMIN_TOKEN_SHA256` según etapa 4 y reiniciar el backend
   con estas variables de entorno. En producción usar `NODE_ENV=production` y las
   opciones TLS existentes del backend (`TLS_CERT_FILE`, `TLS_KEY_FILE`). Todas
   las rutas administrativas remotas requieren HTTPS; solo el desarrollo directo
   en loopback admite HTTP. No se confía en cabeceras de proxy. No hace falta
   modificar `.env`. Crear/importar módulos o reiniciar sigue sin consultar DVR.

5. Configurar la credencial del DVR desde la terminal del servidor, usando un
   usuario del DVR con los permisos mínimos de lectura necesarios. El siguiente
   ejemplo envía únicamente a la API central HTTPS, no directamente al DVR:

   ```powershell
   $api = Read-Host 'URL HTTPS de la API central, sin /api final'
   if (([uri]$api).Scheme -ne 'https') { throw 'Se requiere HTTPS para este procedimiento' }
   $deviceId = Read-Host 'ID registrado del DVR autorizado'
   if ($deviceId -notmatch '^[1-9][0-9]*$') { throw 'ID no valido' }
   $secureToken = Read-Host 'Clave administrativa' -AsSecureString
   $adminToken = ([PSCredential]::new('admin', $secureToken)).GetNetworkCredential().Password
   $dvrCredential = Get-Credential -Message 'Cuenta de lectura del DVR'
   try {
     $headers = @{ Authorization = "Bearer $adminToken" }
     $body = @{ username = $dvrCredential.UserName; password = $dvrCredential.GetNetworkCredential().Password } | ConvertTo-Json -Compress
     Invoke-RestMethod -Method Post -Uri "$api/api/devices/$deviceId/credentials" -Headers $headers -ContentType 'application/json' -Body $body
   } finally {
     Remove-Variable body, headers, adminToken, secureToken, dvrCredential -ErrorAction SilentlyContinue
   }
   ```

   Revisar la URL HTTPS de confianza antes de ingresar secretos. No desactivar la
   validación TLS para este paso. El envío configura el sobre cifrado y no consulta
   el dispositivo. La contraseña existe temporalmente en la memoria de esta terminal
   y del backend; nunca se ingresa en Tauri ni se guarda en el cliente.

6. **Solo cuando el operador decida realizar la prueba real**, abrir
   `npm run desktop:dev`, seleccionar el DVR, autorizar la sesión administrativa y
   pulsar **Verificar ahora**, confirmando la acción. Alternativamente, un operador
   autorizado puede enviar el POST con la confirmación indicada en el contrato.
   Consultar fecha, canales, HDD y compatibilidad; luego **Ver historial**.
   No hay diagnóstico real ejecutado como parte de esta entrega.

### Pruebas y archivos — etapa 5

```powershell
npm test
npm run desktop:test
# Integraciones aisladas con PostgreSQL; ISAPI permanece simulado:
$env:TEST_POSTGRES = '1'
$env:TEST_INVENTORY_POSTGRES = '1'
$env:TEST_DIAGNOSTICS_POSTGRES = '1'
npm test
Remove-Item Env:TEST_POSTGRES, Env:TEST_INVENTORY_POSTGRES, Env:TEST_DIAGNOSTICS_POSTGRES
# Ventana real; solo lee health/branches/inventario, sin pulsar Verificar ahora:
npm --prefix desktop run test:native
```

Resultado verificado: **60 pruebas backend y 50 frontend aprobadas**, sin omisiones al habilitar las tres integraciones PostgreSQL. Pasó la regresión en ventana Tauri/WebView2 recompilada, con HTTP local, sucursales deshabilitadas e inventario. Una prueba adicional en Edge recorrió HTTPS → API → PostgreSQL → dos simuladores ISAPI en loopback: Digest, ambos formatos/modelos, HDD lleno, autenticación fallida e historial. Una comprobación TLS local rechazó un certificado autofirmado sin confianza y lo aceptó con CA explícita y SAN de IP válido, sin alterar la validación global.

La base real conserva dos DVR, ocho canales y **cero comprobaciones, incidencias y credenciales**. No quedaron esquemas temporales. Se verificó por SHA-256 que .env y las migraciones 001/002/003 permanecen intactos. No se habilitaron destinos reales, claves de cifrado, credenciales ni consultas a los DVR. La administración del backend sigue cerrada por defecto. No hubo push.

Los tests crean/eliminan esquemas temporales con nombre aleatorio. No leen claves
reales ni ejecutan solicitudes contra las IP de los DVR. Las pruebas de transporte
usan servidores efímeros en 127.0.0.1; las de servicio inyectan respuestas simuladas.
La dependencia nueva es `fast-xml-parser` 5.11.2 (versión fijada en package-lock).

Creados:

- `backend/src/adapters/recorders/hikvision/{digest,transport,parse,index}.js`.
- `backend/src/diagnostics/{errors,targets,credentials,service}.js`.
- `backend/src/routes/diagnostics.js`.
- `backend/test/hikvision.test.js`, `diagnostics.test.js`, `diagnostics.integration.test.js`.
- `frontend/js/diagnostics-app.js` y `desktop/test/diagnostics.test.js`.

Modificados:

- `backend/src/app.js`, `backend/src/adapters/registry.js` y `backend/src/adapters/README.md`.
- `frontend/index.html`, `frontend/css/styles.css`, `frontend/js/inventory-app.js`, `frontend/js/inventory-api.js`.
- `desktop/test/inventory.test.js`: regresión para reflejar la observación manual en el inventario.
- `package.json`, `package-lock.json`, `README.md` y `desktop/README.md`.

## Inventario de dispositivos y canales — etapa 4

La pestaña **Dispositivos** consulta el inventario de PostgreSQL, permite filtrar
por sucursal y muestra el detalle de cada DVR/NVR y sus canales. Los formularios
permiten registrar y editar dispositivos y canales con autorización administrativa.
No se consulta ninguna IP de equipos ni se habilita monitoreo.

Se reutilizan `devices` y `dvr_channels`. La nueva migración
`003_device_inventory.sql` agrega protocolo, cámara asociada, sucursal del canal
y observación de video fechada. Las migraciones 001 y 002 se conservan intactas.
La base impide IP duplicada dentro de una sucursal, canal repetido en un DVR,
cámara de otra sucursal o de otro tipo y canales que superen una capacidad conocida.
La capacidad admite cantidades distintas de cuatro; también puede quedar desconocida.
Reducirla por debajo de los canales registrados o mover un equipo con asociaciones
incompatibles se rechaza, sin eliminar esos vínculos.

### Instalación y registro piloto explícito

Desde la raíz, usando la configuración PostgreSQL existente:

```powershell
npm ci
npm --prefix desktop ci
npm run db:migrate
npm run inventory:pilots -- --apply-pilots
npm start
# En otra terminal:
npm run desktop:dev
```

Guardar `http://127.0.0.1:3000` en la aplicación de desarrollo. En producción y
para servidores remotos usar HTTPS y autorizar el origen exacto en CORS, según
la configuración existente. No se agregan dependencias de ejecución en esta etapa.

El registro piloto es una operación administrativa deliberada; no ocurre al
iniciar el servidor, abrir la ventana o aplicar migraciones. Puede repetirse:

| Sucursal | Marca / modelo | IP | Canales |
| --- | --- | --- | --- |
| 35 | Hikvision DS-7104HGHI-F1 | 172.168.135.8 | 4 |
| 65 | Hikvision DS-7104HGHI-M1/T | 172.168.165.8 | 4 |

Se crean ocho **posiciones de canal**, sin inventar cámaras físicas, nombres,
series, firmware, puertos, protocolos, credenciales ni comprobaciones.
Se conservan los nombres y asociaciones ya registrados. Una discrepancia de
identidad o una sucursal piloto habilitada produce un conflicto y revierte toda
la operación. Las sucursales y dispositivos piloto permanecen deshabilitados.
El botón «Registrar pilotos 35 y 65» ofrece la misma operación mediante una
confirmación explícita y autorización administrativa.

### Autorización de escrituras

Por defecto la edición está cerrada. Para habilitarla, el administrador genera una
clave aleatoria en **su terminal privada**:

```powershell
npm run inventory:admin-key
```

El comando muestra una clave de sesión administrativa y su hash SHA-256, sin
escribir archivos. Conservar la clave mediante el procedimiento interno de secretos.
Configurar **solo el hash** en el entorno del proceso servidor y reiniciarlo:

```powershell
$env:INVENTORY_ADMIN_TOKEN_SHA256 = Read-Host 'Hash SHA-256 administrativo'
npm start
```

No es necesario modificar `.env`. Nunca colocar la clave en el código, URLs,
comandos compartidos, logs o ejecutable. Ingresar la clave en «Administración del
inventario → Autorizar edición». El cliente la conserva únicamente en memoria,
limpia el campo inmediatamente y la olvida al cerrar autorización, recargar la
ventana o cambiar de servidor. No guarda cookies ni credenciales de dispositivos.
La URL pública del backend sigue siendo el único dato persistido localmente.

Las escrituras requieren `Authorization: Bearer <clave>`, verificada contra el hash
con comparación de tiempo constante. HTTP administrativo se acepta únicamente en
desarrollo mediante conexión directa de loopback y Host `localhost` o `127.0.0.1`,
sin cabeceras de proxy. Con `NODE_ENV=production`, incluso loopback requiere HTTPS.
Para administración remota usar TLS directo del servidor con las opciones existentes
`TLS_CERT_FILE` / `TLS_KEY_FILE`; no se confía en `X-Forwarded-Proto` ni se activa
`trust proxy`. Un despliegue detrás de proxy necesita diseñar explícitamente esa
confianza antes de habilitar sus escrituras. Rotar o quitar el hash y reiniciar
revoca la clave anterior. Los errores no devuelven SQL, credenciales ni rutas internas.
CORS mantiene orígenes exactos y admite el preflight de Authorization/POST/PATCH.

### API

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/devices` | Listado; filtros `branch_number`, `device_type`, `limit` (1–1000), `offset` |
| POST | `/api/devices` | Registrar dispositivo, autorización obligatoria |
| GET | `/api/devices/:id` | Detalle sin credenciales |
| PATCH | `/api/devices/:id` | Editar metadatos, autorización obligatoria |
| GET | `/api/devices/:id/channels` | Canales y cámara asociada |
| POST | `/api/devices/:id/channels` | Registrar canal, autorización obligatoria |
| PATCH | `/api/devices/:id/channels/:channelId` | Editar canal/cámara, autorización obligatoria |
| GET | `/api/inventory/access` | Disponibilidad de edición/autorización, sin secretos |
| POST | `/api/inventory/pilots` | Registro idempotente; autorización y `{"confirm":"REGISTER_PILOTS"}` |

Los dispositivos requieren `branch_number`, `name`, `device_type`, `ip_address`.
Son opcionales `manufacturer`, `model`, `port`, `protocol`, `channel_capacity`,
`firmware_version`, `serial_number`; desconocidos se omiten o son `null`.
Tipos: dvr, nvr, camera, computer, ip_phone, router, printer.
Protocolos de inventario: http, https, rtsp, onvif, tcp, udp, snmp, sip; registrarlos
no ejecuta conexiones. Puerto/cantidad de canales: enteros entre 1 y 65535.
Solo DVR/NVR admiten capacidad. Los canales requieren `channel_number` y aceptan
`name` y `camera_device_id` opcional de una cámara de la misma sucursal.
Una cámara solo puede ocupar un canal por DVR. Para cámaras analógicas sin IP,
identificar la cámara con el nombre de canal; no inventar una IP para registrarla.
No se admiten campos de credenciales, habilitación o estado en estas escrituras.

El estado **actual** siempre es «Sin verificar» en esta etapa. Una observación
fechada puede mostrar «Histórico: Normal» o «Histórico: Sin video», con fecha local;
nunca se presenta como una comprobación actual. Los nuevos canales muestran
«Sin comprobaciones registradas». La API separa `last_video_state` / `last_checked_at`
de `current_state: "unverified"` y `observation_is_current: false`.

### Archivos de esta etapa

Creados:

- `database/migrations/003_device_inventory.sql`.
- `backend/src/inventory/validation.js`, `admin.js`, `service.js`.
- `backend/src/routes/inventory.js`.
- `backend/scripts/seed-pilots.js`, `admin-key.js`.
- `backend/test/inventory.test.js`, `inventory.integration.test.js`.
- `frontend/js/inventory-api.js`, `inventory-app.js`.
- `desktop/test/inventory.test.js`.

Modificados:

- `backend/src/app.js`, `backend/src/db/database.js`, `backend/src/middleware/branches-cors.js`.
- `backend/test/health.test.js`: la prueba de ruta inexistente usa una ruta que sigue sin implementar.
- `frontend/index.html`, `frontend/css/styles.css`, `frontend/js/app.js`, `frontend/js/desktop-app.js`.
- `desktop/scripts/test-native.cjs`: añade lectura del inventario en WebView2.
- `package.json`: comandos administrativos explícitos.
- `README.md`, `desktop/README.md`.

### Verificación

```powershell
npm test
npm run desktop:test
# Integración SQL aislada: crea y elimina únicamente un esquema temporal de pruebas.
$env:TEST_INVENTORY_POSTGRES = '1'
$env:TEST_POSTGRES = '1'
npm test
Remove-Item Env:TEST_INVENTORY_POSTGRES
Remove-Item Env:TEST_POSTGRES
# Backend local en 3000 y pilotos registrados; abre WebView2 con perfil temporal:
npm --prefix desktop run test:native
Invoke-RestMethod http://127.0.0.1:3000/api/health
Invoke-RestMethod http://127.0.0.1:3000/api/branches
Invoke-RestMethod http://127.0.0.1:3000/api/devices
Invoke-RestMethod http://127.0.0.1:3000/api/devices/1/channels
```

El último ejemplo usa el ID 1; consultar el listado para obtener los IDs reales.
La regresión nativa recompila con Cargo `--offline --locked`; requiere Rust,
Build Tools de Visual Studio, WebView2 y las dependencias Rust ya descargadas.
Comprueba la política nativa, HTTP local, sucursales deshabilitadas, persistencia,
lectura del inventario y edición bloqueada sin clave. No realiza consultas a DVR.
Las pruebas backend cubren validaciones, denegación por defecto, HTTPS de producción,
CORS, errores seguros, concurrencia de duplicados y asociaciones reales en PostgreSQL.
Las de frontend cubren formularios, filtros, estados, historial y autorización solo
en memoria, incluida la llegada tardía de respuestas tras cerrar sesión.

Resultado verificado el 23/10/2026: **37 pruebas backend y 43 frontend aprobadas**,
sin omisiones con ambas integraciones PostgreSQL habilitadas. También pasó la
regresión nativa de WebView2 después de recompilar (fue necesario cerrar la ventana
anterior que bloqueaba el ejecutable). Se abrió una ventana Tauri real y leyó
sucursales, dispositivos y canales desde el backend local.

Una comprobación adicional en Edge con HTTPS real y esquema PostgreSQL temporal
verificó alta/edición de un DVR de ocho canales, una cámara vinculada al canal 8,
CORS exacto, autorización, repetición del registro piloto y recarga sin clave.
El esquema temporal se eliminó. La excepción a la confianza del certificado fue
exclusiva del navegador de prueba, sin alterar TLS de la aplicación.

En la base del proyecto se aplicó 003 y se ejecutó el registro piloto dos veces:
los mismos dos DVR y ocho posiciones de canal, cero cámaras físicas inventadas,
cero comprobaciones e incidencias. Ambas sucursales y ambos DVR siguen deshabilitados.
Se verificaron por SHA-256 los archivos 001, 002 y .env: permanecen idénticos.
Las escrituras del servidor de desarrollo siguen cerradas hasta que el administrador
configure explícitamente su hash externo; no se generó ni persistió una clave real.

Esta etapa no agrega ISAPI, escaneos, temporizadores de monitoreo, alertas,
actualizaciones, publicación ni cambios en `.env` o credenciales existentes.

## Correccion de inicializacion nativa - etapa 3.1

Se reprodujo el rechazo en una ventana WebView2 real, con perfil temporal y sin
inyectar la bandera desde Playwright. La ventana usaba un ejecutable anterior al
cambio de main.rs: el binario no contenia __LA_PLATA_DEV__, mientras que el archivo
Rust si la definia. La propiedad estaba ausente en window y globalThis. No se
confirmo un fallo de orden/contexto ni de tauri::is_dev(): recompilar el mismo
codigo restablecio la propiedad antes de que el frontend leyera la politica.
La verificacion nativa posterior paso con HTTP local, health/branches y recarga.
Las pruebas normales pasaron: 16 backend y 33 desktop; la prueba optativa PostgreSQL
se omitio en esta ejecucion. No se modificaron los casos anteriores.

No se atribuye sin evidencia el origen del binario viejo a Cargo o al observador
de archivos de red. Es necesario cerrar las ventanas antiguas para usar el nuevo.

Ahora el script nativo esta en desktop/src-tauri/src/runtime-policy.js y main.rs
lo incluye mediante include_str!, de modo que Cargo registra tambien esa fuente
como dependencia. La bandera sigue calculandose exclusivamente en Rust mediante
tauri::is_dev() y debug_assertions, y es inmutable. Un separador explicito al inicio
lo independiza del ultimo token del IPC al concatenarse; es una defensa adicional,
no la causa observada del incidente.

Si una ventana Tauri no recibe la bandera, el frontend mantiene HTTPS obligatorio
y muestra un error de inicializacion nativa que pide reiniciar/recompilar. No
infiere desarrollo por hostname, localStorage, parametros ni opciones editables.
Tambien distingue los errores de URL, lectura/escritura del almacenamiento, red,
identificacion del servicio y consulta de sucursales, sin copiar errores internos.

Cerrar la ventana anterior y volver a ejecutar desde la raiz:

```powershell
npm run desktop:dev
```

Para repetir las verificaciones normales y la regresion en WebView2 REAL:

```powershell
npm test
npm run desktop:test
# Requiere backend local iniciado en 127.0.0.1:3000 y sucursales piloto disponibles:
npm --prefix desktop run test:native
```

La regresion nativa compila antes de abrir el .exe, usa un perfil temporal separado
y activa depuracion WebView2 solo para ese proceso en un puerto local efimero.
No usa addInitScript, no falsifica __LA_PLATA_DEV__, no modifica la configuracion
normal del WebView y no configura depuracion en el producto. Lee la propiedad real,
verifica HTTP local, health/branches y recarga con las sucursales 35/65 deshabilitadas.
Cargo se ejecuta con --offline --locked; requiere las dependencias Rust ya disponibles
tras una compilacion de desarrollo. La primera prueba puede demorar en la carpeta
compartida. playwright-core es una dependencia exclusiva de pruebas; no se empaqueta.

La regresion automatizada del script incluido por Rust prueba ademas el caso
modo de produccion (desarrollo=false), la concatenacion al IPC y el diagnostico de una bandera ausente.
La CSP de produccion y el rechazo de HTTP remoto permanecen sin cambios. No se
modifican PostgreSQL, migraciones, .env ni credenciales, ni se publica el proyecto.

## Desarrollo local HTTP - etapa 3.1

El cliente conserva HTTPS para conexiones remotas y compilaciones de produccion.
Solo en desarrollo acepta HTTP si el host escrito es exactamente 127.0.0.1 o
localhost. Se rechazan otras IP, IPv6, subdominios que los imitan, nombres con punto
final y aliases numericos/hexadecimales de loopback. No se admiten credenciales,
parametros ni fragmentos. La CSP de desarrollo autoriza explicitamente el puerto
3000 de esos dos hosts; otros puertos requieren agregarlos de forma explicita a
devCsp. No hay comodines en las fuentes HTTP ni en los origenes CORS.

El modo se define en Rust usando tauri::is_dev() y debug_assertions y se inyecta
como un valor inmutable antes de cargar el frontend. No se decide mediante la URL,
localStorage, NODE_ENV del cliente ni querystring. Sin esa senal nativa el frontend
aplica produccion. Incluso tauri build --debug conserva el modo de produccion.
No se agregan permisos nativos ni plugins.

La politica csp de produccion sigue usando connect-src https:. devCsp agrega solo
http://127.0.0.1:3000 y http://localhost:3000. Una direccion HTTP guardada en desarrollo
no autoriza HTTP al abrir una compilacion de produccion: se pide corregirla antes de
realizar solicitudes. Se mantiene la misma clave local de URL y no se guardan secretos.

### Verificacion local

Desde la raiz del proyecto, abrir dos terminales. En rutas UNC de Windows usar
pushd en CMD como se explica en la instalacion. No es necesario cambiar .env ni
las credenciales PostgreSQL si el backend local ya esta configurado.

Primera terminal (si ya esta iniciado, reiniciar solo el backend de este proyecto):

```powershell
npm start
```

El backend debe escuchar en 127.0.0.1:3000 en HTTP local. Si se configuraron rutas
TLS externamente, usar una terminal de desarrollo con TLS_CERT_FILE y TLS_KEY_FILE
vacias para el proceso, sin sobrescribir archivos con secretos.

Segunda terminal, con Rust/Cargo, MSVC, Windows SDK y WebView2 instalados:

```powershell
npm run desktop:dev
```

En la interfaz, guardar http://127.0.0.1:3000 (o http://localhost:3000 si ese nombre
resuelve a la interfaz donde escucha el backend). Al guardar o reabrir se consulta
primero GET /api/health y se verifica el servicio la-plata-it-monitor; solo despues
se consulta GET /api/branches. No hay polling. Ante un fallo se ofrece Reconectar.
La direccion 127.0.0.1 siempre corresponde al equipo donde corre el cliente.

Ambas rutas aplican la misma lista CORS exacta. La configuracion prevista de la
etapa 3 ya incluye http://tauri.localhost, http://localhost:1430 y
http://127.0.0.1:1430, sin comodines. Son origenes de la INTERFAZ, distintos de la
URL del backend. El puerto 1430 es el predeterminado del servidor de recursos de
Tauri. No se modifico .env en esta etapa; si el origen real es otro, autorizarlo
explicitamente mediante configuracion del servidor.

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/health
Invoke-RestMethod http://127.0.0.1:3000/api/branches
npm test
npm run desktop:test
# Incluye la prueba optativa de lectura contra PostgreSQL real:
$env:TEST_POSTGRES = '1'
npm test
Remove-Item Env:TEST_POSTGRES
```

Resultados de etapa 3.1: 17 pruebas backend y 27 desktop aprobadas (44 en total),
incluida PostgreSQL real. Se mantienen los casos previos, adaptando el doble de
health y la espera asincrona de las pruebas de interfaz al nuevo chequeo previo.
Verificacion adicional en Edge: HTTP real al puerto 3000, health, branches, CORS,
persistencia, reconexion manual y rechazo HTTP con validacion/CSP de produccion.
La prueba de Edge emula exclusivamente la senal nativa de modo; no compila Rust.

El servicio antiguo que ocupaba 127.0.0.1:3000 respondia 404 en branches. Se verifico
su identidad y comando antes de reiniciarlo con el backend actualizado. Ambas rutas
ahora devuelven 200 y las sucursales reales 35 y 65 siguen deshabilitadas. No se
cambiaron datos ni se contactaron DVR. El servicio de frontend ya existente en el
puerto 1430 se conservo; el servidor temporal de pruebas se cerro al finalizar.

Los hashes SHA-256 confirman que .env y todas las migraciones permanecen identicos.
No se agregaron dependencias en ese hito. La compilacion y verificacion nativa se
completan en la correccion posterior documentada arriba; no se genera instalador ni se hace push.

Referencias de implementacion:
[devCsp](https://v2.tauri.app/reference/config/#securityconfig),
[inicializacion Tauri](https://docs.rs/tauri/latest/tauri/struct.Builder.html#method.append_invoke_initialization_script)
y [modo de Tauri](https://docs.rs/tauri/latest/tauri/fn.is_dev.html).

## Integracion actual - etapa 3

`GET /api/branches` consulta PostgreSQL y devuelve exclusivamente `number`, `name`,
`default_dvr_ip` y `enabled`, ordenados por numero. No filtra sucursales deshabilitadas.
La interfaz usa esos datos reales; no contiene registros de sucursales de respaldo.
Las migraciones iniciales siguen creando solo las sucursales 35 y 65, sin habilitarlas.

Se comprueba health y luego branches una vez al abrir la interfaz si hay URL guardada, al guardar una
URL y al pulsar **Actualizar**. No hay polling, monitoreo, escaneo ni consultas ISAPI.
La navegacion incluye Sucursales y espacios deshabilitados para futuros modulos.

Estados: sin configurar, cargando, conectado, lista vacia y error. Una respuesta
vacia sigue siendo una conexion exitosa. El limite de espera es de 10 segundos.
Cambiar o borrar la URL cancela la consulta anterior; sus resultados tardios no
pueden sobrescribir los nuevos. Los nombres se muestran como texto, nunca como HTML.

### Preparar el servidor central

Desde la raiz del proyecto, instalar las dependencias y verificar la base existente:

```powershell
npm ci
npm run db:check
```

Si todavia no se aplicaron las migraciones de etapa 1 a la base exclusiva del proyecto,
ejecutar `npm run db:migrate`. Esta etapa no agrega ni modifica migraciones y no las
ejecuta automaticamente al iniciar la API.

En el `.env` del SERVIDOR configurar una lista explicita de origenes autorizados:

```dotenv
CORS_ALLOWED_ORIGINS=http://tauri.localhost,http://localhost:1430,http://127.0.0.1:1430
TLS_CERT_FILE=
TLS_KEY_FILE=
```

Los origenes anteriores corresponden a la interfaz Tauri en Windows y al servidor
local de recursos de `tauri dev`, cuyo puerto predeterminado es 1430. No son la URL
del backend. Si el puerto/origen real cambia, agregar exactamente el usado y reiniciar
el backend. No usar `*`, `null`, rutas ni una barra final. Los origenes remotos deben
ser HTTPS; HTTP solo se admite para los nombres locales previstos de Tauri/desarrollo.
Con la lista vacia se rechazan las solicitudes que traen `Origin`.

Para HTTPS directo, completar **ambas** variables TLS con rutas a un certificado PEM
valido para el nombre del servidor y su clave privada. Mantener esos archivos fuera
de `frontend/`, limitar su acceso al proceso servidor y no versionarlos. El cliente
Windows debe confiar en la CA que emitio el certificado; no se desactiva su validacion.
La clave privada nunca se envia al cliente.

Alternativamente, dejar ambas variables TLS vacias y usar un proxy HTTPS delante de
Express HTTP local. Sin TLS ni proxy, `/api/health` y las pruebas HTTP locales siguen
funcionando. Produccion y conexiones remotas requieren HTTPS; desarrollo admite HTTP local como se explica en etapa 3.1.

```powershell
npm start
```

La API conserva HOST y PORT configurados. Para acceso desde otros equipos, el servidor
central debe escuchar en la interfaz autorizada y su URL HTTPS debe ser accesible.
No se ha configurado ni desplegado un servicio de produccion en esta etapa.

### Ejecutar la interfaz Windows

Desde la raiz, con los prerrequisitos nativos de Tauri instalados:

```powershell
npm --prefix desktop ci
npm run desktop:dev
```

Si se trabaja desde una ruta UNC, usar `pushd` en CMD como se explica en la seccion
de instalacion. En la interfaz, **Configurar direccion del servidor**, ingresar la
URL HTTPS base y pulsar **Guardar y conectar**. Se acepta la raiz del servidor, un
prefijo de proxy o un sufijo `/api`; la aplicacion agrega la ruta de sucursales sin
duplicar ese sufijo. No introducir credenciales, parametros ni fragmentos.

La URL sigue guardandose localmente con la misma clave de etapa 2. Nunca se guarda
una conexion PostgreSQL ni se copian variables del servidor al cliente. Las solicitudes
usan `credentials: omit`, no siguen redirecciones y no guardan respuestas en cache.
La CSP de produccion conserva recursos locales y habilita `connect-src https:` para el backend configurable. La excepcion HTTP local se limita a devCsp de etapa 3.1, sin nuevos permisos ni plugins nativos.

### Verificar la API y las pruebas

```powershell
# Usar la URL real del backend, sin incluir /api al final en este ejemplo:
$backendUrl = Read-Host 'URL HTTPS base del backend'
Invoke-RestMethod -Uri ($backendUrl.TrimEnd('/') + '/api/branches')
npm test
npm run desktop:test
```

Para repetir la prueba de solo lectura contra el PostgreSQL configurado en `.env`:

```powershell
$env:TEST_POSTGRES = '1'
npm test
Remove-Item Env:TEST_POSTGRES
```

Sin TEST_POSTGRES=1, la prueba PostgreSQL se omite y las otras pruebas usan dobles
controlados. La prueba real compara la respuesta API con una consulta directa y
verifica que no cambien los registros. Las pruebas de interfaz usan jsdom sin abrir
Tauri ni contactar dispositivos.

Resultados de esta etapa:

- 14 pruebas backend aprobadas, incluida la integracion PostgreSQL real.
- 16 pruebas desktop aprobadas, incluidas las 3 existentes de configuracion.
- Verificacion adicional en Edge headless con la CSP real, dos servidores HTTPS
  locales, CORS y PostgreSQL real: las sucursales 35 y 65 se muestran deshabilitadas;
  persistencia, ancho de 480px y desconexion verificados.
- Para esa verificacion aislada se creo un certificado temporal y solo el contexto
  de pruebas del navegador acepto ese certificado. No se instalo en Windows, no se
  redujo la validacion TLS del producto y no se generaron claves dentro del proyecto.
- Migraciones y pruebas previas verificadas por SHA-256; sin cambios en datos,
  habilitacion de sucursales ni solicitudes a los DVR.
- La ejecucion nativa Tauri sigue pendiente por ausencia de Rust/Cargo, MSVC y Windows
  SDK en este equipo. Edge valida el frontend, no sustituye la prueba del WebView nativo.

Dependencias agregadas: `cors` en el backend y `jsdom` como dependencia de desarrollo
de desktop. No hay nuevas dependencias de ejecucion en el frontend ni plugins Tauri.

CORS controla los origenes de lectura del navegador; no autentica usuarios. Esta
etapa no incorpora autenticacion de usuarios de la API, que sigue pendiente dentro
de la arquitectura acordada. Las solicitudes sin Origin se permiten para herramientas
como PowerShell y las comprobaciones del servidor. `/api/health` conserva su respuesta.

Referencias: [CORS en Express](https://expressjs.com/en/resources/middleware/cors/) y
[CSP en Tauri](https://v2.tauri.app/security/csp/).

## Cliente Windows - etapas 2 y 3

La bienvenida de escritorio reutiliza `frontend/` desde `desktop/`. La URL HTTPS
se configura en el cliente, comienza vacia y permite consultar sucursales al guardarla. No se almacenan
credenciales en el ejecutable ni se inicia el backend al abrir la aplicacion.

Con los prerrequisitos nativos de Tauri instalados, desde la raiz:

```powershell
npm --prefix desktop ci
npm run desktop:dev
npm run desktop:test
```

Ver [desktop/README.md](desktop/README.md) para dependencias, pruebas realizadas,
limitaciones del entorno y el comando preparado para generar posteriormente un
instalador NSIS privado `.exe`: `npm run desktop:build`.

La instalacion y documentacion del backend de etapa 1 se conservan a continuacion.
PostgreSQL no es requisito para abrir la bienvenida de escritorio.

## Requisitos del backend

- Node.js 22 o superior y npm.
- PostgreSQL 15 o superior con una base exclusiva y un usuario propio.
- Acceso al registro npm para instalar las dependencias.

## Instalacion

En una terminal dentro de `la-plata-it-monitor`:

```powershell
npm ci
Copy-Item .env.example .env
```

Si se trabaja desde la ruta de red UNC de Windows, abrir CMD y usar `pushd` para
asignar una unidad temporal antes de ejecutar npm (evita errores de npm sobre UNC):

```bat
pushd "\\192.168.11.103\Usuarios$\5200788\Documents\Proyecto de Monitoreo de equipos\la-plata-it-monitor"
npm ci
copy .env.example .env
```

Al terminar se puede ejecutar `popd` en esa misma terminal.
No sobrescribir un `.env` ya configurado. Editarlo con las credenciales reales de
PostgreSQL; no versionarlo ni compartirlo. Las variables del proceso tienen prioridad.

Crear una base NUEVA mediante psql o pgAdmin, con una cuenta administradora.
Ejemplo interactivo en psql (el comando password solicita la clave sin escribirla en SQL):

```sql
CREATE ROLE la_plata_monitor LOGIN;
\password la_plata_monitor
CREATE DATABASE la_plata_it_monitor OWNER la_plata_monitor;
```

No ejecutar las migraciones contra una base del sistema de tickets ni contra otras
bases existentes. Configurar PGDATABASE=la_plata_it_monitor en `.env` y completar
PGHOST, PGPORT, PGUSER y PGPASSWORD. Para servidores remotos usar TLS con PGSSL=true;
si la CA es privada, indicar PGSSL_CA_FILE. La validacion del certificado permanece activa.

```powershell
npm run db:check
npm run db:migrate
npm start
```

Visitar http://127.0.0.1:3000/api/health:

```json
{"status":"ok","service":"la-plata-it-monitor","stage":1}
```

`health` indica disponibilidad HTTP y funciona sin base de datos. No afirma que
PostgreSQL este disponible; para eso existe `db:check`. HOST y PORT son configurables;
por defecto escucha solo en 127.0.0.1. `npm run dev` reinicia Node al cambiar archivos.
La API expone GET /api/branches en modo lectura; no expone credenciales ni operaciones de administracion.

## Estructura

```text
la-plata-it-monitor/
  .env.example
  .gitignore
  package.json
  package-lock.json
  README.md
  backend/
    scripts/
      check-db.js
      migrate.js
    src/
      app.js
      server.js
      config/env.js
      db/pool.js
      routes/health.js
      routes/branches.js
      config/cors.js
      config/tls.js
      db/database.js
      middleware/branches-cors.js
      adapters/
        README.md
        registry.js
        recorders/.gitkeep
        cameras/.gitkeep
        computers/.gitkeep
        ip-phones/.gitkeep
        routers/.gitkeep
        printers/.gitkeep
    test/
      config.test.js
      health.test.js
      branches.test.js
      branches.integration.test.js
      tls.test.js
  database/
    migrations/
      001_initial_schema.sql
      002_pilot_branches.sql
  frontend/
    index.html
    assets/app-icon.svg
    css/styles.css
    js/app.js
    js/backend-config.js
    js/api.js
    js/desktop-app.js
    assets/.gitkeep
    css/.gitkeep
    js/.gitkeep
  desktop/
    README.md
    package.json
    package-lock.json
    test/backend-config.test.js
    test/api.test.js
    test/frontend-integration.test.js
    src-tauri/
      Cargo.toml
      build.rs
      tauri.conf.json
      src/main.rs
      capabilities/main-window.json
      icons/icon.ico
      icons/icon.png
```

El frontend contiene la bienvenida HTML/CSS/JavaScript de etapa 2 y su configuracion
local de URL HTTPS, reutilizadas por Tauri. Incluye consulta API de sucursales, sin dashboard completo.
El backend Express conserva sus rutas y no sirve el frontend.

## Base de datos

| Tabla | Proposito |
| --- | --- |
| branches | Numero entre 1 y 65, nombre, habilitacion e IP DVR sugerida |
| devices | Equipos de cada sucursal, direccion manual, tipo, modelo, firmware, capacidades y estado |
| device_credentials | Reserva para credenciales cifradas con AES-256-GCM y referencia a clave externa |
| dvr_channels | Canales variables de DVR/NVR con numero unico por grabador |
| checks | Historial de comprobaciones por equipo o canal, metodo y resultado |
| incidents | Incidencias, severidad, estado, comprobacion de origen y resolucion |
| schema_migrations | Control de migraciones aplicadas y checksum SHA-256 |

Relaciones: sucursal 1:N dispositivos; dispositivo 1:N canales, comprobaciones e
incidencias. Una credencial cifrada por dispositivo. Las claves compuestas impiden
asociar un canal o una comprobacion a otro equipo. Solo DVR/NVR admiten canales.
Los historiales restringen borrados para conservar su integridad.

La IP sugerida se calcula como `172.168.(100 + numero).8`: sucursal 35 corresponde
a `172.168.135.8` y sucursal 65 a `172.168.165.8`. No se corrige ni interpreta el
rango de red indicado. `devices.ip_address` es explicita: admite excepciones,
IPv4/IPv6 y varios DVR en una sucursal. No existe unicidad por sucursal/tipo.

La migracion 002 crea SOLO las sucursales 35 y 65, ambas deshabilitadas. No crea
dispositivos, canales ni credenciales y no contacta ninguna IP. Las otras 63
sucursales no se cargan. No existe planificador ni proceso de monitoreo.

Capacidades y capacidad de canales comienzan desconocidas; no se asume que un DVR
sea de 4, 8 o 16 canales ni que implemente ISAPI. Un adaptador futuro debera detectar
sus capacidades y usar metodos compatibles; puede reportar unsupported.

`npm run db:migrate` aplica archivos SQL ordenados en una transaccion con bloqueo
para evitar ejecuciones concurrentes. Repetirlo no vuelve a insertar los datos.
Si cambia una migracion aplicada, se rechaza la ejecucion. Crear una migracion nueva
para cambios futuros. No se incluyen reversiones destructivas automaticas.

## Credenciales

No se reciben ni guardan credenciales de equipos en esta etapa. La tabla reserva
un sobre cifrado (ciphertext, nonce de 12 bytes, etiqueta de 16 bytes y referencia
a clave) y carece de columnas de usuario/contrasena en texto plano. Una etapa futura
debe cifrar conjuntamente usuario y contrasena antes de insertar, con una clave
AES-256 externa a PostgreSQL y nonces aleatorios nuevos; nunca guardar la clave en
la tabla. El esquema por si solo no implementa cifrado: aun no hay un flujo para
cargar ni descifrar secretos. No insertar texto plano en campos binarios o JSON.

La clave de PostgreSQL se suministra por entorno/archivo local excluido de Git;
para despliegue usar un gestor de secretos y permisos limitados al archivo.
`capabilities`, `details`, descripciones y logs nunca deben contener secretos ni
respuestas crudas de dispositivos. Los errores del backend no muestran las claves.

## Pruebas

```powershell
npm test
npm run db:check
npm run db:migrate
npm run db:migrate
```

`npm test` verifica el endpoint HTTP real, el 404 y la validacion de configuracion,
sin depender de PostgreSQL ni contactar dispositivos. `db:check` y las migraciones
requieren una instancia PostgreSQL configurada. La segunda migracion debe quedar
registrada una sola vez aunque se ejecute nuevamente el migrador.

Verificacion manual despues de migrar:

```sql
SELECT number, default_dvr_ip, enabled FROM branches ORDER BY number;
-- 35 | 172.168.135.8 | false
-- 65 | 172.168.165.8 | false
SELECT count(*) FROM devices; -- 0
SELECT name FROM schema_migrations ORDER BY name; -- 2 migraciones
```

## Alcance pendiente por indicacion del usuario

Dashboard, monitoreo automatico, descubrimiento de capacidades, protocolos de
diagnostico, autenticacion ISAPI e inteligencia artificial quedan fuera de esta
entrega. No hay barridos de red ni conexiones a los dispositivos de las sucursales.

Referencias de implementacion: [Express](https://expressjs.com/en/guide/migrating-5/)
y [node-postgres](https://node-postgres.com/features/connecting).

## Resultado de validacion de la etapa 1

- 2 pruebas automatizadas del backend aprobadas: HTTP/404 y configuracion.
- Sintaxis de todos los archivos JavaScript del backend verificada con `node --check`.
- Ambas migraciones ejecutadas en PostgreSQL embebido aislado (PGlite), con 13
  verificaciones aprobadas de datos iniciales, IP calculadas, varios DVR, excepciones
  de IP, tipos de equipos, unicidad, claves foraneas, resolucion de incidencias y
  formato de credenciales cifradas. PGlite solo se uso en un directorio temporal;
  no es dependencia del proyecto ni sustituye la prueba contra un servidor real.
- `db:check` devolvio el error controlado esperado al faltar configuracion local.
  No se ejecuto el migrador Node contra un servidor PostgreSQL: queda pendiente
  validar conexion, permisos, bloqueo, checksum y repeticion con una instancia real
  configurada mediante `.env`.
- No se contactaron equipos ni se hicieron barridos de sucursales.


## Etapa 5.3: detección de canales K1 y sincronización manual

Se reconocen exclusivamente los nuevos valores observados `1280*720(HD720P)P25` y `1280*720(HD720P)P30` como señal de entrada. `NO VIDEO` confirma pérdida; `PAL` y valores ausentes o desconocidos permanecen sin verificar. Cada canal conserva su interpretación independiente. Esta consulta no informa grabación.

Se corrigió la selección de consultas: un formato moderno no reconocido (`invalid_response`), además de un endpoint incompatible, permite un único intento legacy. Los fallos de autenticación, conexión, TLS y tiempo de espera no activan esa alternativa. Todos los intentos y sus fechas quedan registrados; un formato recuperado no invalida el resultado obtenido por legacy. La lista legacy válida de 16 elementos ya era aceptada como estructura; faltaba reconocer los formatos HD. Sin una captura completa del incidente no se atribuye su rechazo a esos textos: se reproduce y corrige el camino moderno inválido que impedía llegar a legacy.

Al ejecutar **Verificar ahora** con autorización administrativa, los números de canal identificados por una consulta reconocida se insertan de forma transaccional e idempotente. No se crean posiciones por deducción ni cámaras ficticias. La capacidad solo aumenta al mínimo requerido por el mayor número de canal observado; nunca disminuye. No se borran canales existentes ni se cambian sus nombres, cámaras asociadas o habilitación. El resultado conserva `channel_inventory` con cantidad añadida y capacidades anterior/posterior. La interfaz actualiza su inventario desde la API y mantiene el resultado fechado, separado de grabación y de cualquier monitoreo en vivo.

No se necesitan migraciones adicionales. No se registra ni consulta automáticamente la sucursal 26: las pruebas usan exclusivamente respuestas simuladas y esquemas PostgreSQL temporales. La fixture XML reconstruye los números y valores informados; no pretende ser una captura íntegra del DVR.

Verificación desde PowerShell, ubicado en la raíz del proyecto:

```powershell
npm.cmd test
npm.cmd run desktop:test
# Incluir pruebas PostgreSQL aisladas; requiere una base de desarrollo accesible.
$env:TEST_POSTGRES='1'
$env:TEST_INVENTORY_POSTGRES='1'
$env:TEST_DIAGNOSTICS_POSTGRES='1'
npm.cmd test
Remove-Item Env:TEST_POSTGRES, Env:TEST_INVENTORY_POSTGRES, Env:TEST_DIAGNOSTICS_POSTGRES
```

Las pruebas no ejecutan consultas ISAPI reales ni modifican las tablas del esquema operativo. No ejecutar una verificación real como parte de esta entrega.

## Etapa 5.4: verificación manual de grabaciones

En **Dispositivos → detalle de un DVR** se agrega **Verificar grabaciones**, con progreso, resultados por canal e historial propios. Es independiente de **Verificar ahora**: no consulta señal/HDD ni cambia sus estados, capacidades, inventario o fechas de observación. Las sucursales pueden seguir deshabilitadas para monitoreo.

La búsqueda consulta únicamente metadatos del **flujo principal** de los canales registrados. Tracks: canal × 100 + 1 (101, 401, 801, 1601, etc.); no hay un límite fijo de cuatro canales ni reglas por modelo. Se prueban mediante simulaciones los DVR F1 de la sucursal 35, M1/T de la 65 y K1 de 16 canales de la 26. La compatibilidad física queda pendiente de la primera operación manual autorizada; esta entrega no contacta esos equipos.

Interpretación:

- **Grabación encontrada:** segmento de video del track solicitado, identificado por el mismo searchID y con intervalo que cruza los 15 minutos consultados. No confirma continuidad, integridad reproducible ni que siga grabándose ahora.
- **Sin grabación encontrada:** búsqueda válida y completa sin coincidencias en ese track e intervalo. No diagnostica por sí sola una falla del HDD: puede existir grabación por eventos o una demora de indexación.
- **Sin verificar:** hora ambigua, track/endpoint no compatible, respuesta incompleta, error de autenticación/conexión, plazo o límite agotados. Nunca se convierte un error en ausencia de grabaciones.

El backend lee `GET /ISAPI/System/time`. Usa el instante y offset ISO 8601 informado, o una zona POSIX fija si la hora no trae offset. No usa la hora del equipo Windows ni sustituye una hora DVR inválida por la del servidor. Si hay reglas DST sin offset explícito, devuelve Sin verificar en lugar de adivinar. El intervalo absoluto dura 15 minutos y se envía en UTC; se muestra también en la zona fija informada o, para zonas con DST, con el offset explícito de esa lectura. El historial conserva la hora original, zona, intervalo UTC/local, fecha del servidor, duración y diferencia aproximada entre relojes. Una diferencia mayor de dos minutos se advierte visualmente; la aplicación no corrige el reloj del DVR.

El transporte permite `POST` únicamente en `/ISAPI/ContentMgmt/search`, como consulta de metadatos. Digest firma el método POST real; Basic sigue restringido a HTTPS, los certificados continúan validándose y se rechazan redirecciones. No existe descarga ni reproducción: `playbackURI`, nombres de archivos y respuestas crudas se descartan antes de persistir o responder al cliente. GET sigue limitado a rutas explícitas; no se habilitan escrituras de configuración del DVR.

La búsqueda envía un track y `maxResults=1`: para comprobar existencia basta una coincidencia válida, incluso con estado MORE; no se pagina ni descarga el video. Se admite XML/JSON y las variantes documentadas `trackList`/`searchResultPostion` y `trackIDList`/`searchResultPosition`. Ante rechazo de formato se permite una única alternativa por canal y se reutiliza el esquema cuando se valida. Autenticación, conexión, TLS y timeout detienen las búsquedas restantes, que quedan Sin verificar. Los errores explícitos del dispositivo no se disfrazan como errores de formato.

Límites: canales secuenciales por DVR, máximo 64 búsquedas lógicas por operación (incluidas alternativas), 4 segundos por solicitud HTTP y plazo total de red de 60 segundos. Cada consulta puede requerir un intercambio Digest adicional. Los canales pendientes quedan Sin verificar. La operación comparte el bloqueo por dispositivo y el máximo global de dos verificaciones con señal/HDD y la configuración de credenciales. No hay cola automática, reintentos indefinidos, escaneos ni tareas periódicas.

API administrativa, con autorización Bearer de sesión, HTTPS en producción y CORS exacto existentes:

- `POST /api/devices/:id/recordings`, cuerpo exacto `{"confirm":"RUN_MANUAL_RECORDINGS"}`.
- `GET /api/devices/:id/recording-checks?limit=20&offset=0`, paginado; no contacta el DVR.

El cliente no puede elegir destinos, tracks o intervalos en el cuerpo ni en la URL de la operación. Se reutilizan destino autorizado y credenciales cifradas en el servidor. Durante la búsqueda, un cambio de destino o de identidades de canal se registra como conflicto y deja los canales Sin verificar.

**Persistencia:** sin migración adicional ni dependencias nuevas. La tabla `checks` admite `manual_recordings` para el resultado completo e `isapi_recording` para cada canal, vinculados mediante `parent_check_id`; se guardan también los intentos fechados. No se alteran resultados anteriores, tablas de inventario, estados de señal, credenciales operativas o diagnósticos HDD. Los endpoints e historial de diagnóstico anteriores conservan su comportamiento.

### Primera verificación manual real (no ejecutada en esta entrega)

1. Comprobar que el DVR y sus canales estén registrados (4 o 16 según el inventario real), que el destino exacto ya esté autorizado y que existan credenciales cifradas válidas en el servidor con permisos para leer hora y buscar grabaciones. Se conserva la configuración segura de la etapa 5; no incrustar secretos en el cliente.
2. Iniciar el backend con `npm.cmd start` y el cliente con `npm.cmd run desktop:dev`, usando la URL del servidor ya configurada. Para clientes remotos/producción usar HTTPS y un origen CORS autorizado.
3. Abrir **Dispositivos**, seleccionar un solo DVR y autorizar la sesión administrativa existente. Las credenciales DVR no se introducen en Tauri.
4. Pulsar **Verificar grabaciones** y confirmar la consulta. Esa confirmación inicia consultas reales exclusivamente al dispositivo seleccionado. Revisar fecha, reloj/zona, intervalo y resultados por canal. El botón anterior de señal/HDD no es un requisito ni se ejecuta automáticamente.
5. Consultar **Historial de grabaciones**. Si el cliente pierde conexión o vence su espera, consultar primero el historial antes de repetir: el servidor puede estar finalizando la operación.

### Pruebas de la etapa

```powershell
# Desde la raíz del proyecto; no contactan DVR reales.
npm.cmd test
npm.cmd run desktop:test
# Incluir suites PostgreSQL en esquemas temporales independientes.
$env:TEST_POSTGRES='1'
$env:TEST_INVENTORY_POSTGRES='1'
$env:TEST_DIAGNOSTICS_POSTGRES='1'
npm.cmd test
Remove-Item Env:TEST_POSTGRES, Env:TEST_INVENTORY_POSTGRES, Env:TEST_DIAGNOSTICS_POSTGRES
```

Las suites usan respuestas ISAPI simuladas y servidores HTTP de prueba en loopback. Las credenciales simuladas solo se guardan cifradas en esquemas PostgreSQL temporales, eliminados al terminar. Cubren relojes/zonas, cruces de medianoche, tracks 4/16, XML/JSON, ausencia válida frente a errores, alternativas acotadas, Digest POST, restricciones del transporte, autorización/CORS, persistencia sin cambios de señal/HDD, historial, concurrencia y cambios durante la consulta. No se abre ni prueba un DVR real automáticamente.

Referencias de protocolo: [Hikvision, búsqueda de archivos mediante ISAPI](https://www.hikvisioneurope.com/eu/portal/portal/Technology%20Partner%20Program/03-How%20to/How%20to%20search%20and%20download%20the%20video%20file%20from%20NVR%20via%20ISAPI.pdf), [Hikvision, ISAPI General Application Developer Guide (copia del documento del fabricante)](https://raw.githubusercontent.com/loozhengyuan/hikvision-sdk/master/resources/isapi.pdf) y [Hikvision, IP Media Device Management Protocol](https://www.hikvision.msk.ru/_fr/0/IP_Media_Device.pdf). Se usan los contratos de búsqueda y tiempo; no se implementan las operaciones de descarga ni modificación descritas en esos documentos.
Resultado de validación de esta entrega: **110 pruebas backend y 63 frontend aprobadas, cero fallos y cero omisiones**, con las suites PostgreSQL habilitadas. Por la inestabilidad de lecturas de dependencias sobre UNC se usó una copia temporal local sin `.env`; se comprobaron hashes de los archivos de implementación y pruebas contra el proyecto. La configuración PostgreSQL se heredó solo en memoria. La interfaz se validó con JSDOM; no se ejecutó una verificación real ni se abrió una nueva ventana nativa Tauri para esta etapa. `.env` y las cuatro migraciones anteriores conservaron sus SHA-256.
## Etapa 5.5: períodos, grabación por movimiento y búsqueda paginada

Esta etapa reemplaza los límites de búsqueda de la 5.4. **Verificar grabaciones** permite seleccionar **15 minutos**, **24 horas** o **7 días**. Cambiar el selector no consulta el DVR: siempre se requiere la acción manual y autorización administrativa. La ausencia de coincidencias puede depender del movimiento y ahora se guarda como resultado neutral (`status=ok`, `state=not_found`) cuando la búsqueda se completó. No implica falla, alerta, daño HDD ni ausencia de señal.

La operación conserva el intervalo del reloj del DVR y divide el período desde el extremo más reciente: 15 minutos en un intervalo; 24 horas en cuatro de 6 horas; 7 días en siete de 24 horas. Se consulta un track principal por canal. Se recorren todas las páginas del intervalo con el mismo `searchID`, posiciones crecientes según el número de resultados recibido y `maxResults=40`. Si aparece una grabación y termina la paginación de ese intervalo, no se consultan intervalos anteriores: los más nuevos ya fueron comprobados y no hace falta buscar fechas más antiguas para determinar la última del período.

Cada canal conserva los tres estados anteriores. Se agrega `last_recording_at` (inicio del segmento más reciente encontrado), `last_recording_end_at`, `search_complete`, `latest_verified`, cobertura de intervalos y cantidad de consultas. La interfaz muestra la fecha y distingue **Última verificada** de **Hallazgo parcial; última no confirmada**. Un hallazgo confirmado se conserva si falla una página posterior, pero no se presenta como la última grabación definitiva. **Sin grabación encontrada** solo se muestra cuando se completaron todos los intervalos sin coincidencias; búsquedas incompletas sin evidencia quedan **Sin verificar**.

Límites de consultas, adicionales a las restricciones de transporte previas:

- Máximo 256 búsquedas lógicas por operación y 16 por canal, incluidas alternativas de formato. Cada consulta puede requerir un intercambio Digest adicional.
- Máximo 8 páginas por intervalo y 40 registros por página. Se detectan páginas repetidas, conteos incongruentes, búsquedas sin progreso y respuestas ajenas al track/searchID/intervalo solicitado.
- Solicitudes secuenciales por DVR, timeout HTTP de 4 segundos y plazo total de red de 60 segundos para 15 minutos o 120 segundos para períodos largos. El cliente espera 75/135 segundos respectivamente.
- Se conservan los bloqueos por dispositivo y el máximo global de dos verificaciones; no hay cola, ejecución periódica ni reintentos indefinidos. Alcanzar un límite produce un aviso de búsqueda parcial, nunca ausencia falsa ni una falla de cámara.

### Correcciones del parser y del mensaje de la sucursal 26

El código anterior rechazaba páginas con más de un resultado (`numOfMatches > 1`) y solo admitía algunas representaciones de fecha/zona. Además, la interfaz mostraba el mismo mensaje de zona horaria para cualquier `invalid_response` de búsqueda. Se corrigieron estos defectos reproducibles con XML/JSON simulado: listas de hasta 40 elementos, estructuras `searchMatchItem`/`matchElement`, variantes de lista y posición, booleanos textuales/numéricos y fechas con fracciones de hasta nueve dígitos u offsets con/sin dos puntos. Las fracciones se conservan hasta precisión de milisegundos. El perfil legacy conserva el formato previo de consulta; el alternativo puede declarar expresamente contenido de video. Un resultado plano sin descriptor multimedia solo se acepta en el contexto de una consulta de un track principal de video identificado; tipos explícitos ajenos a video se rechazan.

Los errores de reloj se identifican como `invalid_time` (**No se pudo interpretar la hora o zona horaria del DVR**), separados de los de contenido de búsqueda `invalid_response` (**Respuesta de búsqueda no interpretable**). Un elemento incorrecto no borra evidencia válida de la misma página, pero impide afirmar que la última grabación quedó completamente verificada. No se guardan respuestas crudas, `playbackURI`, credenciales ni nombres de archivo.

No se dispuso de una captura íntegra anonimizada del incidente de la sucursal 26 ni se contactó ese DVR. Por tanto, la causa exacta de su respuesta particular y la compatibilidad física deben confirmarse con la primera acción manual autorizada; no se atribuye el incidente a una zona o campo específico sin evidencia. Las pruebas de regresión reproducen los rechazos confirmados en el código.

### Fechas y zonas horarias

El instante con offset ISO explícito sigue siendo autoritativo. Para horas sin offset se admiten zonas POSIX fijas (incluidas variantes como `CST+3:0:0`), zonas IANA mediante `Intl` de Node.js y reglas POSIX DST `Mmes.semana.día[/hora]`. Se contemplan reglas hemisféricas norte/sur y la variante Hikvision `DSThh:mm:ss` de adelanto explícito. `timeType=UTC` permite interpretar una hora UTC sin sufijo. No se interpreta una abreviatura aislada desconocida ni una regla no soportada.

Las horas locales ambiguas o inexistentes durante cambios DST quedan Sin verificar si no traen offset; no se aplica el offset actual a una grabación histórica para adivinar su fecha. El intervalo absoluto dura 24 o 168 horas reales, y sus extremos locales se calculan con el offset de cada fecha. Se conserva la hora/zona informada y la advertencia de diferencia de reloj. No se ajusta el reloj del equipo ni se sustituye por la hora del servidor.

### API, persistencia y compatibilidad

`POST /api/devices/:id/recordings` admite el cuerpo `{"confirm":"RUN_MANUAL_RECORDINGS","period":"24h"}`. Los únicos períodos permitidos son `15m`, `24h`, `7d`; omitir `period` conserva los 15 minutos de clientes anteriores. Se rechazan fechas libres, destinos, tracks, períodos arbitrarios y parámetros adicionales. El historial sigue en `GET /api/devices/:id/recording-checks?limit=20&offset=0` con el período original de cada búsqueda, aunque se cambie el selector de la aplicación.

**No se necesitan migraciones ni dependencias nuevas.** Se reutiliza `checks` y se conserva el historial anterior; no se convierte ni reescribe su estado. Las fechas observadas de señal, el inventario y HDD permanecen independientes. Los nuevos detalles de grabación son versión 2. Los resultados antiguos se muestran como históricos y, si no verificaron la última fecha, no se les atribuye esa garantía. No se modifican credenciales, `.env`, migraciones anteriores ni habilitación de monitoreo.

### Verificación manual

1. Ejecutar backend (`npm.cmd start`) y Tauri (`npm.cmd run desktop:dev`) con la configuración segura existente.
2. En **Dispositivos**, abrir un DVR registrado y autorizar la sesión administrativa. Confirmar que sus canales correspondan al inventario real (4/16 según equipo).
3. Seleccionar **15 minutos**, **24 horas** o **7 días**, pulsar **Verificar grabaciones** y confirmar. Esta es la única acción que inicia consultas reales al DVR seleccionado.
4. Revisar fecha, zona, período, estado por canal y última grabación. Para equipos por movimiento, ampliar el período si no hay coincidencias; eso no convierte la ausencia en una falla.
5. Si aparece un límite o error, conservar el aviso parcial y consultar el historial antes de repetir. No interpretar un hallazgo parcial como última grabación confirmada. Comparar, cuando corresponda, con la reproducción manual del DVR por los medios internos existentes; esta aplicación no reproduce ni descarga videos.

Las pruebas se ejecutan con los comandos de la etapa anterior (`npm.cmd test`, `npm.cmd run desktop:test` y las tres variables `TEST_*_POSTGRES=1` para integración aislada). Incluyen los tres modelos 26/35/65, períodos largos, último hallazgo entre páginas desordenadas, ausencia neutral por movimiento, límites, páginas repetidas, XML/JSON, DST, errores separados, API administrativa, historial y persistencia sin modificar señal/HDD. Ninguna prueba requiere DVR real.

Las variantes de búsqueda y paginación siguen los contratos de `CMSearchDescription`/`CMSearchResult` de la [guía ISAPI de Hikvision (documento del fabricante)](https://raw.githubusercontent.com/loozhengyuan/hikvision-sdk/master/resources/isapi.pdf); las respuestas simuladas son fixtures de prueba y no capturas reales de las sucursales.
Resultado de validación de la etapa 5.5: **124 pruebas backend y 67 frontend aprobadas, sin fallos ni omisiones**, incluyendo PostgreSQL en esquemas temporales y todos los casos previos. La ejecución se realizó en una copia temporal local para evitar lecturas inestables sobre UNC; se verificaron SHA-256 contra los diez archivos de implementación y pruebas del proyecto. No se copió `.env`; la configuración de pruebas PostgreSQL se heredó en memoria. `.env` y las cuatro migraciones previas permanecen intactos. La interfaz se validó con JSDOM; no se abrió una nueva ventana nativa ni se consultaron DVR reales.
## Etapa 5.6: respuestas de grabaciones y diagnóstico técnico anonimizado

Se conserva la búsqueda manual de 15 minutos, 24 horas y 7 días, con los mismos destinos autorizados, credenciales cifradas y límites de tiempo/concurrencia. Señal, HDD e historial de grabaciones permanecen independientes. No se requieren migraciones ni dependencias nuevas.

### Hallazgos confirmados en el código

Antes de esta etapa, el parser rechazaba cualquier página con más de 40 segmentos, aunque todos sus elementos fueran válidos: confundía el tamaño solicitado con un límite absoluto de respuesta. También descartaba la página completa por un conteo ausente/inconsistente y convertía las distintas causas por segmento en un simple contador de errores. Al envolver las excepciones se perdía el motivo técnico. Por eso el mensaje genérico no permitía distinguir una estructura nueva, una fecha, un track o un problema de paginación.

Se admiten ahora hasta **256 elementos recibidos por página**, manteniendo `maxResults=40` en la solicitud y los límites existentes de cuerpo, profundidad y número de nodos. Si el DVR devuelve más elementos de los pedidos, se registra `requested_page_exceeded`; si la página está completa, la posición avanza por el número real de elementos. No se eleva ningún límite de consultas ni se realizan reintentos indefinidos.

Una página con un conteo incoherente o con algunos segmentos inválidos puede aportar evidencia positiva verificable: se conservan los segmentos válidos, pero la búsqueda queda parcial y no se confirma la última grabación. Una página vacía, incompleta o inválida nunca se transforma en **Sin grabación encontrada**. Se conservan las estructuras XML/JSON conocidas, namespaces, listas `searchMatchItem`/`matchElement`, múltiples segmentos, fechas con offset/fracciones y el descriptor multimedia vacío de variantes legacy en el contexto validado de un track principal de video. Tipos explícitos ajenos a video siguen rechazándose.

La paginación también detecta respuestas sin progreso que repiten solamente un subconjunto de segmentos anteriores, incluso si cambian el tamaño de página o informan OK. El hallazgo se conserva, pero la última grabación queda sin confirmar.

### Qué aporta el diagnóstico técnico

Cada intento puede guardar una sección `technical` en `checks`, en el resultado general y en los canales afectados. Solo contiene valores de listas permitidas, números acotados, booleanos y descripciones de formato. Incluye formato XML/JSON, tamaño acotado, HTTP si fue informado por el transporte, esquema de consulta, posición de página, estado conocido, correspondencia del searchID como booleano, forma de lista, conteo declarado/recibido y cantidades de segmentos válidos/inválidos.

Los motivos concretos incluyen `count_mismatch`, `count_missing_or_invalid`, `root_unrecognized`, `list_unrecognized`, `search_id_mismatch`, `track_mismatch`, `media_type_invalid`, `date_format_invalid`, `date_calendar_invalid`, `date_offset_invalid`, `timezone_missing_or_unsupported`, `local_time_ambiguous`, `local_time_nonexistent`, `segment_order_invalid`, `segment_outside_interval`, `xml_malformed` y `pagination_stalled`. Se conserva un máximo de ocho ejemplos por página, con índice, campo (`start_time`, `end_time`, etc.), presencia de fecha, forma ISO, precisión fraccional y tipo de offset. Autenticación, incompatibilidad y errores explícitos del dispositivo no se ocultan con alternativas de formato.

No se guardan ni exportan XML/JSON crudos, valores desconocidos de estado, nombres de campos desconocidos, credenciales, encabezados, IP internas, `playbackURI`, nombres de archivo, números de serie ni identificadores de búsqueda. El informe para compartir también omite dispositivo, sucursal, IDs de base de datos y fechas concretas. No se registran cuerpos de respuesta en consola.

En la interfaz, los canales afectados muestran un motivo específico adicional. El bloque desplegable **Diagnóstico técnico anonimizado** permite seleccionar un informe JSON y copiarlo mediante Ctrl+C. La selección no descarga archivos ni usa servicios externos. El exportador reconstruye el informe mediante otra lista explícita de campos y valores permitidos; nunca serializa el objeto completo del resultado. El informe se limpia al cambiar de equipo/servidor/autorización o al obtener un historial vacío.

Los históricos previos siguen disponibles sin modificaciones. Si no contienen detalles técnicos, el informe indica `diagnostics_available=false`: no es posible reconstruir retroactivamente un motivo que no se guardó.

### Caso real de la sucursal 26 y evidencia pendiente

El resumen informado (05/11/12/13/16 encontrados, 08 sin coincidencias y otros diez sin verificar) **no identifica la causa exacta** de esas diez respuestas. Se corrigieron defectos reproducibles del parser, pero no se dispone de los CMSearchResult reales que permitan atribuirles ese caso. No se contactó el DVR durante el desarrollo.

Para completar el diagnóstico del incidente necesitamos un **informe anonimizado de una búsqueda nueva** con esta versión. Incluye todos los canales, por lo que permite comparar los afectados con los correctos en una sola operación. Si revela una estructura desconocida y los indicadores no bastan, podría ser necesario un fragmento real de CMSearchResult previamente anonimizado, conservando etiquetas y sustituyendo valores sensibles. No compartir XML crudo ni encabezados de autenticación.

Procedimiento posterior, ejecutado por un administrador:

1. Iniciar backend y aplicación con los comandos existentes (`npm.cmd start`, `npm.cmd run desktop:dev`), sin cambiar credenciales.
2. Abrir el DVR registrado de la sucursal 26, autorizar la sesión y seleccionar **24 horas**.
3. Pulsar **Verificar grabaciones** y confirmar. Esta acción inicia consultas reales únicamente cuando el administrador la ejecuta; no se ejecutó como parte de esta entrega.
4. Revisar los resultados conservados y desplegar **Diagnóstico técnico anonimizado** en ese resultado o en su historial. Pulsar **Seleccionar informe para copiar**, Ctrl+C y compartir solamente ese JSON.
5. No interpretar canales Sin verificar como ausencia de grabaciones; la ausencia válida sigue siendo neutral para cámaras por movimiento.

### Pruebas

Se conservan todas las suites anteriores y se agregan casos de páginas de 64 elementos, conteos incoherentes, XML/JSON incompleto, namespaces, descriptor vacío, campos temporales inválidos/ambiguos, contenido ajeno a video, páginas repetidas/subconjuntos y datos sensibles inyectados en campos ajenos. Un escenario sintético reproduce la distribución 5 encontrados / 1 sin coincidencias / 10 Sin verificar; las fechas inválidas elegidas para esa fixture **no se presentan como la causa real de la sucursal 26**. Las pruebas PostgreSQL comprueban persistencia técnica, conservación de los históricos y ausencia de cambios en señal/HDD.

Comandos de verificación: `npm.cmd test` y `npm.cmd run desktop:test`. Para incluir integración PostgreSQL aislada, establecer `TEST_POSTGRES=1`, `TEST_INVENTORY_POSTGRES=1` y `TEST_DIAGNOSTICS_POSTGRES=1` en la sesión de pruebas y ejecutar nuevamente el backend. Todas las respuestas ISAPI son simuladas; los servidores HTTP de prueba usan loopback. No se descargan videos ni se activan tareas de monitoreo.

Los contratos base siguen la [guía ISAPI del fabricante](https://raw.githubusercontent.com/loozhengyuan/hikvision-sdk/master/resources/isapi.pdf). La tolerancia acotada a páginas mayores que las solicitadas no supone que el firmware del DVR 26 haga eso; el informe permitirá confirmarlo o descartarlo.
El transporte también distingue `response_size_limit` y `request_format_rejected`, guardando únicamente tamaño acotado, formato y HTTP cuando estén disponibles. No conserva el cuerpo que excedió el límite ni el que produjo el rechazo.

Validación final de la etapa 5.6: **138 pruebas backend y 71 frontend aprobadas, cero fallos y cero omisiones**, incluidas las suites PostgreSQL temporales y todas las pruebas anteriores. Por las lecturas inestables sobre UNC se ejecutaron en una copia temporal local sin `.env`, verificando SHA-256 de los diez archivos de implementación/pruebas contra el proyecto. La configuración PostgreSQL se heredó únicamente en memoria. `.env` y las cuatro migraciones previas conservaron sus SHA-256. La interfaz se probó con JSDOM; no se abrió una nueva ventana Tauri ni se consultaron DVR reales. No se modificaron credenciales operativas ni se realizó push.
## Etapa 5.7 — Paginación de grabaciones Hikvision

El diagnóstico anonimizado de la sucursal 26 confirmó la causa del caso pendiente de la etapa 5.6: `MORE`, 40 elementos recibidos y válidos, con `numOfMatches=293`. El parser exigía que el contador coincidiera con los elementos de cada página. Este firmware informa el total de la búsqueda; otros informan solamente la cantidad de la página. Ambas variantes se admiten ahora sin aceptar contadores contradictorios.

La búsqueda mantiene el mismo `searchID`, track e intervalo y avanza por los elementos realmente recibidos mediante `searchResultPosition`: `0, 40, 80, 120, 160, 200, 240, 280`. La última página del caso de prueba contiene 13 segmentos. El total anunciado se conserva como referencia y la búsqueda solo se completa cuando la respuesta terminal y la cantidad acumulada son coherentes. También se admite que la página terminal declare su propio tamaño en lugar del total.

Los perfiles del backend prefieren `searchResultPosition` con `trackList` o `trackIDList`. Para firmwares que rechazan esos formatos se conserva un tercer perfil acotado con la grafía antigua `searchResultPostion`. Se permiten como máximo tres intentos de formato en la primera página, todos dentro de los presupuestos de consultas. El perfil validado se reutiliza; no se cambia de esquema en páginas posteriores ni se reintenta ante autenticación, conexión o TLS fallidos.

Si la respuesta incluye un desplazamiento, debe coincidir con el solicitado. Sin ese campo, se comprueba el avance mediante los segmentos recibidos: páginas repetidas, subconjuntos y solapamientos exactos entre páginas detienen la búsqueda como parcial. Esta política es conservadora: un DVR que repita segmentos en los límites no permite certificar la última grabación. Un desplazamiento incorrecto se informa como `position_mismatch`; un total contradictorio, como `count_mismatch`. El informe anonimizado incluye `position_tag` y el número `expected_total`, sin añadir XML crudo, IP, credenciales ni URI de reproducción.

Los hallazgos válidos se conservan aunque una página posterior falle. Solo una búsqueda completa del intervalo con hallazgos, precedida por intervalos más recientes completos sin coincidencias, permite `latest_verified=true`. Un hallazgo parcial no certifica la última grabación; un error no equivale a ausencia de grabaciones. No se supone un orden de resultados dentro de la búsqueda.

Límites conservados:

- 40 resultados solicitados por página; máximo 8 páginas por intervalo. Con páginas de 40, 293 resultados caben en ocho páginas; cantidades mayores pueden quedar parciales.
- 16 solicitudes por canal y 256 solicitudes de búsqueda por verificación, incluyendo alternativas de formato. Canales secuenciales; máximo dos verificaciones globales y una por dispositivo.
- Plazo total de 60 segundos para 15 minutos y de 120 segundos para 24 horas o 7 días, además de los límites del transporte. El plazo puede producir un resultado parcial aunque no se agote el número de páginas.
- Las particiones de 24 horas y 7 días se mantienen. No se aumentan automáticamente los límites para intentar completar una búsqueda.

No se necesitan migraciones: los resultados, intentos, cobertura y diagnósticos se guardan en el JSON existente de `checks`. No se modifican históricos, señal, HDD, inventario ni habilitación de sucursales. La prueba PostgreSQL utiliza un esquema temporal y transporte simulado.

Archivos de esta corrección: `backend/src/adapters/recorders/hikvision/recordings.js`, `backend/src/adapters/recorders/hikvision/recording-technical.js`, `frontend/js/recordings-report.js`, `backend/test/recording-pagination.test.js` (nuevo), `backend/test/recordings.test.js`, `backend/test/recordings.integration.test.js`, `desktop/test/recordings.test.js` y este README.

Verificación: `npm.cmd test` y `npm.cmd run desktop:test`. Para incluir las integraciones aisladas de PostgreSQL, establecer en la sesión `$env:TEST_POSTGRES='1'`, `$env:TEST_INVENTORY_POSTGRES='1'` y `$env:TEST_DIAGNOSTICS_POSTGRES='1'` antes de ejecutar `npm.cmd test`. No ejecutar migraciones operativas para esta corrección. Todas las respuestas ISAPI utilizadas por las pruebas son simuladas; los segmentos reproducen los contadores del diagnóstico anonimizado, no una captura de videos ni de respuestas reales.
Validación final de la etapa 5.7: **159 pruebas backend y 73 frontend aprobadas (232 en total), cero fallos y cero omisiones**. Incluye PostgreSQL en esquemas temporales, XML/JSON 293/40 MORE para los tres períodos, contadores totales y por página, desplazamientos, páginas repetidas/solapadas, totales incoherentes, límites, autenticación, compatibilidad legacy, historial y exportación anonimizada. Se ejecutó en una copia temporal local sin `.env` debido al acceso UNC, comprobando que los siete archivos de código/pruebas coincidieran por SHA-256 con el proyecto. La configuración PostgreSQL se heredó en memoria. `.env` y las cuatro migraciones conservaron sus hashes. No se consultaron DVR reales, no se descargaron videos, no se cambiaron credenciales y no se realizó push. Se detiene el desarrollo al cierre de esta etapa.
## Etapa 5.8 — Búsqueda adaptativa de la última grabación

La estrategia mantiene los bloques iniciales de 15 minutos, 6 horas y 24 horas para los períodos de 15 minutos, 24 horas y 7 días, respectivamente, ordenados desde el más reciente. Cuando la primera página de un bloque informa más segmentos que la capacidad nominal de ocho páginas de 40, se evita paginar ese bloque completo: se divide en dos intervalos contiguos y se consulta primero la mitad más reciente. Si no se anuncia un total, se permite subdividir al agotar ocho páginas. El proceso retrocede hacia intervalos anteriores únicamente después de completar los más recientes sin coincidencias.

Cada subconsulta usa un searchID nuevo y posición cero; las páginas de una misma subconsulta conservan su searchID y avanzan por el número real de elementos recibidos. Se mantienen la validación de contadores, la detección de páginas repetidas y los perfiles XML de las etapas anteriores. No se supone que el DVR ordena las grabaciones: la última se calcula comparando todos los segmentos válidos del intervalo completo con hallazgos. Los intervalos menores que dos minutos ya no se subdividen; las mitades resultantes tienen como mínimo un minuto.

Los resultados nuevos utilizan `version=3` y separan tres conceptos:

- **Grabación encontrada:** existe al menos un segmento válido, incluso si la búsqueda se interrumpió después.
- **Última grabación confirmada:** `latest_verified=true` cuando el intervalo más reciente con hallazgos se paginó completamente y todos los intervalos más recientes se resolvieron sin coincidencias. No exige recorrer intervalos más antiguos.
- **Búsqueda parcial:** `search_complete=false` cuando quedan intervalos o páginas pendientes, o existe una inconsistencia. Puede coexistir con una última grabación confirmada porque los intervalos omitidos son más antiguos. No equivale a una falla del DVR.

`search_complete=true` se reserva para cobertura coherente de todo el período seleccionado. `intervals` conserva páginas, cobertura y el indicador `superseded` para los intervalos reemplazados por mitades; `pending_intervals` enumera los rangos pendientes y `coverage_status` distingue `complete`, `latest_confirmed` y `partial`. Una respuesta vacía de todas las subdivisiones no puede borrar evidencia confirmada del intervalo padre: una contradicción produce `interval_inconsistent`, mantiene el hallazgo y no confirma la última grabación ni cobertura completa. Los resultados históricos ya guardados no se reescriben.

La interfaz conserva el estado por canal, las fechas e intervalo originales, y añade conteos separados de últimas confirmadas y búsquedas parciales. La última confirmada no implica señal actual ni grabación continua por movimiento. Si existe cobertura parcial, el resultado general puede continuar como `warning` aunque la última esté confirmada; esta advertencia describe cobertura, no una falla de señal o HDD.

### Límites conservados

- Ocho páginas por intervalo o subintervalo y 40 resultados solicitados por página. Un intervalo sustituido puede quedar con páginas pendientes; no se lo marca completo.
- Dieciséis solicitudes de búsqueda por canal y 256 por verificación, contando páginas, subdivisiones y alternativas de formato. No existe un presupuesto adicional para subdividir.
- Plazo total de 60 segundos para 15 minutos y 120 segundos para 24 horas o 7 días; se mantienen los timeouts del transporte, la secuencialidad de canales, las dos verificaciones globales máximas y el bloqueo por dispositivo.

La optimización no garantiza confirmar la última en todos los firmwares ni densidades. Si una ventana mínima sigue saturada, se agota el presupuesto o el DVR repite páginas/ignora intervalos, se conserva un resultado parcial sin aumentar automáticamente los límites.

### Archivos y validación

Archivos modificados: `backend/src/adapters/recorders/hikvision/recordings.js`, `backend/src/adapters/recorders/hikvision/recording-technical.js`, `frontend/js/recordings-app.js`, `frontend/js/recordings-report.js`, `backend/test/recording-pagination.test.js`, `backend/test/recording-periods.test.js`, `backend/test/recordings.integration.test.js`, `desktop/test/recordings.test.js` y este README. Nuevo: `backend/test/recording-optimization.test.js`.

No se necesitan migraciones ni dependencias nuevas: el historial y la cobertura se guardan en los campos JSON existentes de `checks`. Se preservan inventario, señal, HDD, habilitación de sucursales, autorización administrativa, credenciales cifradas y destinos autorizados.

Resultado: **172 pruebas backend y 74 frontend aprobadas (246 en total), cero fallos y cero omisiones**. Se mantienen las regresiones 293/40 MORE y se agregan simulaciones con 500, 1.000 y 1.200 segmentos, conteo total o por página, segmentos desordenados, retroceso sin coincidencias, ventanas ignoradas, contradicciones, saturación extrema, autenticación, aborto y límites para DVR de 4/16 canales. PostgreSQL temporal comprueba persistencia de intervalos sustituidos y pendientes, historial independiente y ausencia de cambios en señal/HDD e inventario. La interfaz se prueba mediante JSDOM; no se abre una nueva ventana Tauri.

Se ejecutó toda la suite en una copia temporal local sin `.env` por las lecturas UNC, heredando configuración PostgreSQL únicamente en memoria. Los nueve archivos de código/pruebas se verifican por SHA-256 contra la copia ejecutada. `.env` y las cuatro migraciones mantienen sus hashes. Todas las respuestas ISAPI son simuladas: no se contactaron DVR reales, no se descargaron videos, no se cambiaron credenciales operativas, no se activó monitoreo y no se hizo push.

### Verificación manual posterior

1. Ejecutar `npm.cmd start` y, en otra terminal, `npm.cmd run desktop:dev` desde la raíz del proyecto. Mantener la configuración segura y las credenciales de servidor existentes.
2. Abrir el DVR registrado de la sucursal 26 y autorizar la sesión administrativa. Seleccionar **24 horas**.
3. Pulsar **Verificar grabaciones** y confirmar la acción. Este paso consulta el dispositivo real únicamente cuando lo ejecuta el administrador; no se ejecutó durante el desarrollo.
4. Revisar los canales 01 y 02: un hallazgo puede mostrar **Última grabación confirmada** y simultáneamente **Búsqueda parcial** si se omitieron intervalos antiguos. Si no se pudo completar el intervalo relevante, la última permanece sin confirmar.
5. Consultar el historial fechado y, si persiste una limitación, seleccionar el informe técnico anonimizado del resultado para compartirlo. No compartir respuestas crudas ni credenciales. Repetir para sucursales 35/65 solo como acciones manuales explícitas.

Para repetir las pruebas: `npm.cmd test` y `npm.cmd run desktop:test`. Para incluir PostgreSQL aislado, establecer `$env:TEST_POSTGRES='1'`, `$env:TEST_INVENTORY_POSTGRES='1'` y `$env:TEST_DIAGNOSTICS_POSTGRES='1'` en la sesión antes del backend. No ejecutar migraciones operativas para esta etapa. El desarrollo se detiene al completar esta entrega.
## Etapa 5.9 — Presentación de grabaciones en horario de Paraguay

La validación real informada por el usuario para la etapa 5.8 (15 canales con última confirmada y uno sin grabaciones en la sucursal 26) se reproduce con datos simulados para verificar la presentación. No se consultó el DVR durante esta corrección.

Las fechas de grabaciones, intervalo consultado, última comprobación y lista del historial se muestran mediante `Intl.DateTimeFormat` con zona explícita **America/Asuncion**, calendario gregoriano y formato `DD/MM/AAAA HH:mm:ss`. Por ejemplo, `2026-10-26T12:12:37Z` se presenta como **26/10/2026 09:12:37**. Se aplican las reglas históricas de la zona, sin restar un offset fijo ni depender de la zona configurada en Windows. Las fechas ausentes, inválidas o sin offset no se interpretan con la zona local: se muestran como No informado. La indicación de horario de Paraguay permanece visible junto a la fecha de comprobación.

El período consultado conserva el valor del resultado o historial mostrado; no se sustituye por la selección actual del formulario. El selector mantiene las opciones de 15 minutos, 24 horas y 7 días. Los timestamps UTC, objetos devueltos por la API y registros PostgreSQL no se modifican.

Presentación de estados:

- **Última grabación confirmada:** el resultado finalizado contiene evidencia y la bandera de última confirmada. Se muestra un indicador verde y la fecha local en una columna independiente.
- **Historial parcialmente revisado:** un único aviso explica que quedaron intervalos antiguos pendientes, sin invalidar la última confirmada. Los canales afectados muestran solamente un indicador breve **Revisión parcial**, vinculado de forma accesible con esa explicación.
- **Sin grabaciones encontradas:** consulta válida sin segmentos; indicador neutral. No implica falla, ya que las cámaras pueden grabar por movimiento.
- **Sin verificar:** error, verificación sin finalizar o evidencia insuficiente para confirmar la última. El motivo se despliega mediante **Ver motivo**. Si ya se encontró un segmento, su fecha permanece visible con la aclaración de que la última no está confirmada.

Los históricos anteriores que solo indican un hallazgo se conservan como Grabación encontrada, sin inventar una confirmación de última. El informe técnico anonimizado y el acceso al historial permanecen disponibles. La corrección afecta exclusivamente a la presentación: no cambia la lógica ISAPI, paginación, límites, autenticación, credenciales, señal, HDD ni el almacenamiento del historial.

Archivos modificados: `frontend/js/recordings-app.js`, `frontend/index.html`, `frontend/css/styles.css`, `desktop/test/recordings.test.js` y este README. Archivos nuevos: `frontend/js/recordings-presentation.js` y `desktop/test/recordings-presentation.test.js`. **No se requieren migraciones ni dependencias nuevas.**

Validación: **172 pruebas backend y 84 frontend aprobadas (256 en total), cero fallos y cero omisiones**, incluidas las integraciones PostgreSQL en esquemas temporales con transporte ISAPI simulado. Las nuevas pruebas incluyen formato exacto, offsets equivalentes, medianoche y cambio de fecha, reglas históricas IANA, fechas inválidas, ejecución con zonas locales UTC/Tokio/Los Ángeles, históricos sin banderas nuevas, estados diferenciados, objetos API sin mutaciones y el escenario de 15 confirmadas/1 sin grabaciones.

También se revisó la vista en Edge headless con datos simulados, solicitudes de red bloqueadas y zona de navegador Asia/Tokyo: mantiene las fechas de Paraguay y no desborda el ancho de 560 px. No se abrió una nueva ventana nativa Tauri ni se consultaron dispositivos reales.

Por el acceso UNC, las suites se ejecutaron en una copia temporal local sin `.env`, heredando la configuración PostgreSQL únicamente en memoria. Se verifican por SHA-256 los archivos entregados frente a los ejecutados, además de la integridad de todo `backend/`, `database/` y `.env`. No se modificaron credenciales operativas, datos históricos ni límites; no se activó monitoreo automático y no se realizó push.

Comandos de verificación: `npm.cmd test` y `npm.cmd run desktop:test`. Las integraciones PostgreSQL aisladas requieren `TEST_POSTGRES=1`, `TEST_INVENTORY_POSTGRES=1` y `TEST_DIAGNOSTICS_POSTGRES=1` en la sesión de pruebas. Para revisar la vista, iniciar el backend y `npm.cmd run desktop:dev`, abrir un DVR y consultar **Historial de grabaciones** con autorización administrativa: esa consulta lee resultados guardados, sin ejecutar una nueva verificación del DVR. El desarrollo se detiene al completar esta etapa.
## Etapa 5.11 — Detectar equipo y reemplazar DVR

Desde **Dispositivos**, un administrador puede elegir **Detectar equipo** para un registro nuevo o filtrar una sucursal, abrir su DVR y elegir **Reemplazar DVR**. La aplicación solicita sucursal, IP, puerto, HTTP/HTTPS, usuario y contraseña del equipo nuevo. La detección es una acción manual explícita y ocurre exclusivamente en Node.js. Primero se muestra una vista previa; el inventario solo cambia después de una segunda confirmación.

### Aprobación previa del destino y credenciales

La variable de servidor `ISAPI_DISCOVERY_TARGETS` es una lista JSON de destinos exactos permitidos. Por defecto vale `[]`: ninguna IP nueva puede consultarse. Cada entrada identifica **branch_number**, **ip**, **port** y **protocol**. No admite comodines, dominios ni aprobación desde el cliente. La sucursal también debe existir en PostgreSQL. Se rechazan loopback, direcciones de metadata/link-local, multicast y direcciones no admitidas por la política IPv4 existente.

Ejemplo para configurar **el proceso del backend de pruebas**, manteniendo las variables y la clave externa ya existentes; reemplazar el marcador por la IP exacta autorizada antes de ejecutar:

```powershell
$env:ISAPI_DISCOVERY_TARGETS='[{"branch_number":35,"ip":"IP_AUTORIZADA","port":443,"protocol":"https"}]'
npm.cmd start
```

El marcador `IP_AUTORIZADA` no es una dirección válida y se rechaza si no se sustituye. Esta lista se configura en el servidor, nunca en Tauri. No es necesario modificar `.env`; `.env.example` solo documenta el valor vacío. Para una CA privada, se puede añadir `ca_file` con una ruta aprobada del servidor. TLS mantiene la validación de certificados. HTTP requiere simultáneamente una entrada exacta con `protocol:"http"` y `allow_insecure_http:true`: las credenciales y los metadatos transitan por una conexión sin cifrado TLS, por lo que esta excepción debe aprobarse expresamente en una red controlada. Basic permanece permitido solamente sobre HTTPS; se reutiliza el transporte Digest existente.

La clave de 32 bytes de `ISAPI_CREDENTIAL_KEY_FILE` debe seguir fuera del proyecto y de PostgreSQL, como en la etapa 5. Las credenciales nuevas se envían únicamente al backend autorizado por HTTPS (o loopback HTTP de desarrollo ya admitido), se eliminan de los campos al terminar/cancelar y no se guardan en localStorage, sessionStorage ni el ejecutable. La vista previa guarda su copia temporal cifrada con AES-256-GCM y la clave externa; el cifrado está vinculado a la autorización de sesión y al destino. Al confirmar, las credenciales se cifran para el **ID nuevo** usando el almacén existente. Las credenciales anteriores no se leen para detectar el equipo nuevo ni se sobrescriben. Ninguna respuesta devuelve contraseñas, cuerpos ISAPI crudos o números de serie.

### Detección y confirmación

Se reutiliza el diagnóstico Hikvision modular, con `/ISAPI/System/deviceInfo`, consulta moderna de canales y alternativa legacy, y las alternativas HDD de las etapas previas. Se obtienen modelo, firmware, canales y HDD según la información disponible. El fabricante informado se distingue de la compatibilidad inferida por el adaptador; si `deviceInfo` no lo informa, la interfaz aclara esa procedencia. No se inventan firmware, números de serie ni posiciones de canales faltantes. Una consulta no compatible o un estado HDD desconocido no se consideran evidencia de daño. El espacio libre cero no implica HDD defectuoso.

Se requiere identidad interpretable y autenticación validada por el transporte en al menos una consulta compatible. Esto admite firmwares con `deviceInfo` público cuando otro GET confirma autenticación. Errores de autenticación, conexión, TLS o timeout impiden confirmar una detección confiable. Las consultas son exclusivamente GET de rutas permitidas: no incluyen búsqueda/descarga de videos, cambios de configuración ni escaneos.

Límites: 20 segundos totales, timeout existente de cuatro segundos por solicitud, como máximo seis consultas GET lógicas con alternativas controladas (hasta dos intercambios HTTP por consulta para autenticación), dos operaciones ISAPI globales compartidas con diagnósticos, bloqueo por destino y por equipo anterior. No se inicia ninguna tarea periódica.

La vista previa dura **cinco minutos**, tiene un máximo de **32 entradas por proceso**, pertenece a la autorización administrativa que la creó y se vuelve a validar al confirmar. Cambiar IP, puerto, protocolo, sucursal o credenciales en el formulario invalida la vista previa. Cerrar autorización, cambiar servidor o navegar a otro equipo limpia campos y descarta respuestas tardías. Las vistas previas residen en memoria: reiniciar el servidor o enviar la confirmación a otra instancia exige detectar nuevamente; con varias instancias se necesita afinidad de sesión para este flujo.

### Identidades e historial

La migración **`005_device_replacements.sql`** añade `lifecycle_status` y `retired_at` a `devices`, crea `device_registrations` para la trazabilidad y adapta índices únicos a equipos activos. Permite reutilizar la IP del anterior sin duplicar otro dispositivo activo. También evita duplicar un endpoint DVR/NVR activo entre sucursales. Si ya existen duplicados incompatibles con esos índices, la migración falla transaccionalmente; no borra ni corrige registros automáticamente.

La confirmación se serializa con las escrituras del inventario y usa el bloqueo del diagnóstico. Crea un dispositivo independiente, canales nuevos y credenciales cifradas nuevas; registra la relación anterior/nuevo, destino aprobado, huella de la autorización administrativa y fecha de detección. Marca el anterior **replaced**, con fecha de retiro y monitoreo deshabilitado. Una confirmación repetida devuelve el mismo dispositivo sin crear duplicados ni repetir ISAPI. Si falla el cifrado, una asociación o un índice, la transacción revierte también el retiro del anterior.

`active` describe la identidad vigente del inventario, no la habilitación de monitoreo: el nuevo equipo también queda con `enabled=false`, al igual que las sucursales piloto. No se copian cámaras, nombres, asociaciones, estados ni fechas de los canales anteriores. Los canales nuevos empiezan Sin verificar y sin cámara asociada, aunque coincida la numeración. La detección normalizada queda como `manual_detection` en `checks` y en la trazabilidad, fechada y separada de los diagnósticos históricos.

Los checks, incidencias, grabaciones, canales y credenciales del anterior se conservan con su ID original. El inventario muestra los IDs relacionados y conserva acceso a sus historiales. Se bloquean sus ediciones y nuevas consultas ISAPI; los botones de historial siguen disponibles. El permiso de detección no se hereda por crear o editar un dispositivo arbitrario: el nuevo ID debe tener la constancia de registro y coincidir con el destino/sucursal aún autorizado en el servidor. Revocar esa aprobación o cambiar la dirección impide consultas posteriores; también se conserva la alternativa de autorización explícita por ID mediante `ISAPI_ALLOWED_TARGETS` existente.

API nueva, siempre con autorización administrativa y CORS exacto:

- `POST /api/inventory/detections`: `confirm:"DETECT_DEVICE"`, sucursal, destino y credenciales nuevas; opcional `replace_device_id`.
- `POST /api/inventory/detections/:previewId/confirm`: `name` y `confirm:"REGISTER_DETECTED_DVR"`.
- `POST /api/devices/:id/replace`: `preview_id`, `name` y `confirm:"REPLACE_DVR"`.

Los endpoints de confirmación no aceptan IP, modelo, credenciales ni otros metadatos modificados por el cliente: utilizan la vista previa validada del servidor. Las respuestas son `no-store`; los errores no reflejan datos internos. Health y las API anteriores permanecen disponibles.

### Archivos creados o modificados

Nuevos:

- `database/migrations/005_device_replacements.sql`.
- `backend/src/adapters/recorders/hikvision/discovery.js`.
- `backend/src/diagnostics/discovery-targets.js`.
- `backend/src/inventory/discovery.js`.
- `backend/src/routes/discovery.js`.
- `frontend/js/discovery-app.js`.
- `backend/test/discovery.test.js` y `backend/test/discovery.integration.test.js`.
- `desktop/test/discovery.test.js`.

Modificados:

- `backend/src/app.js`, `backend/src/inventory/service.js`, `backend/src/diagnostics/service.js`.
- `frontend/index.html`, `frontend/js/inventory-app.js`, `frontend/js/inventory-api.js`, `frontend/js/diagnostics-app.js`, `frontend/js/recordings-app.js`.
- `backend/test/inventory.integration.test.js`, `backend/test/diagnostics.integration.test.js`, `backend/test/channel-discovery.integration.test.js`, `backend/test/recordings.integration.test.js`, `backend/test/signals.integration.test.js` (incluyen el nuevo esquema).
- `desktop/test/inventory.test.js`, `.env.example` y este README.

No hay dependencias nuevas. Las migraciones 001–004 y `.env` permanecen intactos.

### Pruebas y procedimiento manual

Validación final: **192 pruebas backend y 94 frontend aprobadas (286 en total), cero fallos y cero omisiones**. Incluye los tres modelos piloto, XML/JSON, HDD legacy, campos desconocidos, autenticación validada, SSRF, CORS y autorización, expiración, revocación, cifrado, rollback, duplicados, idempotencia, reutilización de IP, canales nuevos independientes, trazabilidad, concurrencia global, timeout, interfaz completa y conservación exacta de checks/incidencias/canales/credenciales del anterior. Se mantuvieron todas las suites previas. Las integraciones usan esquemas PostgreSQL temporales y transportes ISAPI simulados; la migración no se aplicó al esquema operativo.

Por el acceso UNC, las suites se ejecutan en una copia local temporal sin `.env`, heredando la configuración PostgreSQL únicamente en memoria y comparando hashes de los archivos ejecutados con los entregados. Las pruebas de interfaz usan JSDOM; no se abrió una nueva ventana Tauri. No se consultaron DVR reales, no se modificaron credenciales operativas, no se borraron históricos, no se activó monitoreo automático ni se realizó push.

Verificación automatizada:

```powershell
npm.cmd test
npm.cmd run desktop:test
```

Para integrar PostgreSQL aislado: establecer `TEST_POSTGRES=1`, `TEST_INVENTORY_POSTGRES=1` y `TEST_DIAGNOSTICS_POSTGRES=1` en la sesión de pruebas y ejecutar el backend. No se necesitan permisos para consultar DVR: todas las respuestas de estas pruebas son simuladas.

Prueba manual posterior en un servidor de pruebas administrado:

1. Preparar una copia de respaldo de la base y aplicar allí `npm.cmd run db:migrate`; verificar la migración 005. No ejecutar la migración en producción como parte de esta validación.
2. Mantener la clave externa y la autorización administrativa existentes. Aprobar en el servidor la sucursal, IP, puerto y protocolo del DVR nuevo mediante `ISAPI_DISCOVERY_TARGETS` y reiniciar el backend con esa configuración. No introducir credenciales en esa variable.
3. Iniciar `npm.cmd start` y, en otra terminal, `npm.cmd run desktop:dev`. Autorizar la sesión en Dispositivos.
4. Para alta: **Detectar equipo**, elegir sucursal e ingresar destino/credenciales nuevas. Para reemplazo: filtrar la sucursal, abrir el DVR anterior y pulsar **Reemplazar DVR**. No editar el anterior para convertirlo en el nuevo.
5. Confirmar **Detectar equipo**. Este paso realiza las consultas ISAPI reales solo cuando lo ejecuta el administrador; no se ejecutó durante el desarrollo. Revisar fabricante y procedencia, modelo, firmware, canales, HDD y fecha de detección.
6. Si los datos corresponden al equipo nuevo, pulsar **Confirmar registro** o **Confirmar reemplazo**. La confirmación guarda la vista previa sin repetir consultas al DVR.
7. Comprobar el ID independiente, monitoreo deshabilitado, canales nuevos sin cámaras asociadas, vínculo entre equipos y acceso a los historiales del anterior. Una detección posterior, diagnóstico o búsqueda de grabaciones requiere otra acción manual explícita.

El desarrollo se detiene al completar esta etapa.
## Etapa 5.12 — Habilitación ISAPI manual al confirmar el registro

**Esta sección reemplaza la política de autorización posterior al registro descrita en 5.11.** La aprobación inicial del servidor sigue siendo obligatoria para contactar una IP nueva. Después de confirmar un registro válido, el backend conserva esa aprobación como un permiso persistente del dispositivo nuevo; ya no es necesario agregar su ID e IP a `ISAPI_ALLOWED_TARGETS`.

Se corrigieron dos problemas comprobados en el código: la habilitación solo se resolvía mediante una alternativa dependiente de la lista de detección en memoria, y la autorización exigía el fabricante exacto `Hikvision`, aunque la detección admitía nombres como `Hangzhou Hikvision Digital Technology Co., Ltd.`. La autorización nueva conserva el nombre informado y usa la identidad canónica del adaptador únicamente cuando existe una constancia de registro y un permiso creado por el servidor. Esto no atribuye un formato concreto al DVR real sin disponer de su respuesta; son defectos reproducibles cubiertos por pruebas.

### Flujo y controles

1. El administrador del servidor aprueba inicialmente sucursal, IP, puerto, protocolo y, si corresponde, excepción HTTP o CA privada mediante `ISAPI_DISCOVERY_TARGETS`, como en 5.11. La aplicación no puede ampliar esa lista.
2. **Detectar equipo** valida identidad, autenticación y consultas ISAPI compatibles. La vista previa normalizada incluye `authentication_verified=true` e `isapi_verified=true` solamente después de esa validación. Se mantienen los métodos alternativos por firmware y los estados desconocidos de consultas no compatibles.
3. **Confirmar registro** comprueba esas validaciones y revalida la aprobación inicial. En la misma transacción guarda dispositivo independiente, canales, credenciales cifradas, constancia de registro y permiso ISAPI manual vinculado al ID nuevo y al destino exacto. La confirmación no realiza consultas adicionales al DVR.
4. La respuesta informa `manual_isapi_enabled=true`; la interfaz permite usar directamente **Verificar ahora** y **Verificar grabaciones** con la autorización administrativa existente. No se configura una segunda lista por equipo ni se reinicia el servidor para incorporar cada ID.

El permiso incluye ID, sucursal, IP, puerto, protocolo, excepción HTTP aprobada y ruta de CA elegida por el servidor. No contiene contraseñas. Las credenciales continúan en AES-256-GCM con clave fuera de PostgreSQL y quedan vinculadas al ID/destino nuevo. El permiso sobrevive al reinicio del backend y no depende de mantener el destino en la lista de nuevas detecciones.

**Retirar un destino de `ISAPI_DISCOVERY_TARGETS` impide nuevas detecciones, pero no revoca un permiso persistente ya confirmado.** Para deshabilitar ese permiso, un administrador del servidor debe establecer `revoked_at` en `device_manual_isapi_targets` mediante una operación administrada de base de datos. No hay un endpoint de frontend que permita crear o modificar esos permisos. Un permiso revocado no puede eludirse mediante las listas de entorno ni reactivarse repitiendo una confirmación. La desactivación se comprueba antes de cualquier lectura ISAPI posterior.

Cambiar la IP, puerto, protocolo o sucursal del dispositivo no hereda autorización para el destino nuevo. Un alta manual por la API de inventario tampoco obtiene permiso por declarar marca Hikvision ni por enviar `manual_isapi_enabled`: ese campo no es editable desde el cliente. El backend sigue rechazando destinos SSRF, HTTP sin excepción aprobada y equipos reemplazados. HTTPS mantiene la validación de certificados y la CA aprobada; no se desactiva TLS globalmente.

En **Reemplazar DVR**, la misma transacción revoca el permiso del anterior y autoriza al nuevo. Si falla el cifrado, la escritura o una restricción, se revierten también el retiro y la revocación. Los historiales y las credenciales anteriores no se reescriben. La repetición de una confirmación exitosa sigue devolviendo el mismo equipo y no duplica permisos.

`manual_isapi_enabled` es independiente de `devices.enabled`: el nuevo DVR queda habilitado para acciones manuales, mientras que `enabled=false` y las sucursales deshabilitadas conservan la situación del monitoreo periódico. No se inicia una verificación al arrancar, confirmar o cargar un detalle. Se mantienen los límites, bloqueos, períodos de grabaciones y controles administrativos anteriores.

### Migración y compatibilidad

Nueva migración: **`006_manual_isapi_targets.sql`**. Crea `device_manual_isapi_targets`, con referencias al dispositivo y a su registro validado, destino exacto, restricciones para HTTP, fecha de autorización y revocación. No consulta equipos, no modifica checks ni credenciales y no autoriza por defecto todo el inventario.

Los equipos existentes autorizados por `ISAPI_ALLOWED_TARGETS` siguen funcionando. Para registros realizados en 5.11, el backend puede crear el permiso en el primer diagnóstico administrativo únicamente si coinciden la constancia de registro, el destino actual y una aprobación exacta todavía vigente en `ISAPI_DISCOVERY_TARGETS`. La excepción HTTP y la CA se toman de esa aprobación del servidor. No se reconstruyen permisos especulativos desde IP, modelo o resultados históricos. Después de esta promoción ya tampoco se necesita mantener una entrada por ID.

La migración se probó exclusivamente en esquemas temporales. Antes de utilizar la versión actual, aplicar en una base de pruebas administrada:

```powershell
npm.cmd run db:migrate
npm.cmd start
```

Conservar la clave externa y la configuración administrativa existentes. No hace falta editar `.env` ni generar nuevas credenciales para esta corrección. Para un DVR nuevo, aprobar su destino una sola vez para detección, abrir `npm.cmd run desktop:dev`, autorizar la sesión, detectar y confirmar. Luego usar ambos botones directamente. Ese procedimiento manual puede consultar el DVR real solo cuando lo ejecute el administrador; no se ejecutó durante el desarrollo.

### Archivos y pruebas

Nuevos:

- `database/migrations/006_manual_isapi_targets.sql`.
- `backend/test/manual-isapi-targets.test.js`.
- `backend/test/manual-isapi-targets.integration.test.js`.

Modificados:

- `backend/src/diagnostics/discovery-targets.js`, `backend/src/diagnostics/service.js`.
- `backend/src/inventory/discovery.js`, `backend/src/inventory/service.js`.
- `backend/src/adapters/recorders/hikvision/discovery.js`.
- `frontend/js/inventory-app.js`, `frontend/index.html`.
- `backend/test/discovery.integration.test.js`, `backend/test/inventory.integration.test.js`, `backend/test/diagnostics.integration.test.js`, `backend/test/channel-discovery.integration.test.js`, `backend/test/recordings.integration.test.js`, `backend/test/signals.integration.test.js`.
- `desktop/test/inventory.test.js` y este README.

No hay dependencias nuevas. Validación final: **208 pruebas backend y 95 frontend aprobadas (303 en total), cero fallos y cero omisiones**. Se mantuvieron todas las suites previas. Las nuevas regresiones incluyen registro por API y uso inmediato de ambos diagnósticos con las dos listas de diagnóstico vacías, los modelos de sucursales 26/35/65, fabricante completo, persistencia al recrear servicios, idempotencia, revocación sin alternativa por entorno, CA, restricciones HTTP/HTTPS, cambio de destino, altas arbitrarias, promoción segura de registros 5.11 y rollback de reemplazo. La interfaz prueba ambos botones después de confirmar, sin una operación adicional de configuración.

Todas las respuestas ISAPI son simuladas y las integraciones PostgreSQL usan esquemas temporales. Se ejecutó la suite en una copia local sin `.env` debido al acceso UNC, heredando la configuración PostgreSQL únicamente en memoria y verificando la coincidencia de los archivos ejecutados con los entregados por SHA-256. `.env` y las migraciones 001–005 conservan sus hashes. No se abrió una nueva ventana nativa Tauri, no se consultaron DVR reales, no se modificaron credenciales operativas, no se activó monitoreo automático ni se realizó push.

Comandos de verificación: `npm.cmd test` y `npm.cmd run desktop:test`. Para incluir PostgreSQL aislado: establecer en la sesión `TEST_POSTGRES=1`, `TEST_INVENTORY_POSTGRES=1` y `TEST_DIAGNOSTICS_POSTGRES=1` antes de ejecutar las pruebas backend. El desarrollo se detiene al completar esta etapa.
## Etapa 5.14 — Validación integral del reemplazo con datos simulados

Se agregó una prueba reproducible desde la interfaz real en Edge (sin abrir una ventana Tauri nueva), pasando por Express hasta PostgreSQL. ISAPI se sustituye por respuestas simuladas: no se contactan DVR ni se descargan videos.

### Aislamiento y ejecución

El ejecutor crea una instancia PostgreSQL temporal propia, con directorio de datos independiente, puerto aleatorio en `127.0.0.1`, usuario y contraseña SCRAM generados para la prueba y una base `laplata_it_monitor_test_514_<identificador>`. No utiliza la base operativa `laplata_it_monitor` ni necesita permisos de creación de bases en el servidor habitual. Valida el nombre y la base conectada antes de preparar los datos. Aplica las migraciones existentes únicamente en esa instancia.

La copia local ejecutada excluye `.env`; el ejecutor no lo carga y entrega explícitamente la conexión temporal a todas las suites. Las credenciales y claves de cifrado de los casos simulados son nuevas y desechables. Los destinos de documentación usados por las simulaciones no reciben solicitudes de red.

Requisitos: Node.js 22 o superior, las dependencias del proyecto y de `desktop/` ya instaladas, los binarios locales de PostgreSQL (`initdb.exe` y `pg_ctl.exe`) y Microsoft Edge. Se validó con PostgreSQL 18. No se agregaron dependencias.

Desde la raíz del proyecto:

```powershell
npm.cmd run test:replacement
```

Como alternativa para rutas UNC:

```powershell
node backend/scripts/test-replacement.cjs
```

El comando ejecuta todas las pruebas backend y frontend, incluidas las integraciones PostgreSQL, sobre la base independiente. Detiene su propia instancia al terminar y elimina sus archivos temporales si todo pasó. Ante un fallo conserva los registros para investigar. Nunca intenta detener el servicio PostgreSQL habitual.

Opciones de la sesión de pruebas, sin editar `.env`:

- `TEST_POSTGRES_BIN`: carpeta de los binarios PostgreSQL si no están en la ubicación habitual de Windows.
- `TEST_BROWSER_PATH`: ruta de Edge si no se detecta automáticamente.
- `TEST_DEPENDENCY_ROOT`: copia local del mismo proyecto con sus dependencias ya instaladas, para acelerar la copia desde UNC. El código probado siempre procede del proyecto actual.
- `TEST_KEEP_REPLACEMENT_ARTIFACTS=1`: conserva la instancia detenida, registros y captura de la consulta histórica en el directorio temporal informado. Los artefactos contienen solamente datos ficticios de prueba.

### Escenarios y resultados

Se crea una sucursal ficticia con un DVR DS-7104HGHI-F1 de cuatro canales, una cámara asociada, diagnósticos, verificaciones de grabaciones e incidencia. Desde el formulario se detecta un DS-7116HGHI-K1 de dieciséis canales y se confirma el reemplazo, incluso reutilizando la misma IP ficticia.

Se verificó que:

- El anterior queda **Reemplazado**, el nuevo **Activo**, con ID independiente y vínculo de trazabilidad.
- Los canales, asociaciones de cámaras, checks, incidencias, fechas, credenciales cifradas y constancia de registro anteriores permanecen exactamente iguales. Solo cambian los campos previstos de retiro del dispositivo.
- Se revoca el permiso ISAPI anterior y se autoriza el nuevo. Las sucursales y los dispositivos siguen deshabilitados para monitoreo periódico.
- Los dieciséis canales nuevos tienen IDs propios, sin asociaciones de cámaras ni estados observados heredados.
- La repetición de una confirmación devuelve el mismo equipo; no duplica dispositivos ni realiza otra consulta ISAPI.
- La interfaz permite consultar ambos equipos y sus historiales; bloquea nuevos diagnósticos del reemplazado y permite ambos diagnósticos manuales del nuevo.
- Los errores de autenticación, destinos no aprobados, cancelación y duplicados no producen reemplazos incompletos. Una falla inyectada al guardar credenciales revierte dispositivo, canales, retiro, permisos y registro; luego se puede reintentar la misma confirmación.
- La interfaz no conserva credenciales ni autorización administrativa en almacenamiento del navegador. Cargar una pantalla o confirmar el reemplazo no consulta automáticamente un DVR.

Resultado: **209 pruebas backend y 107 frontend aprobadas: 316 en total, cero fallos y cero omisiones**. La integración de navegador incluye once escenarios secuenciales. Se validó la copia ejecutada por SHA-256 y se comprobó también la limpieza automática después de una ejecución exitosa.

Archivos nuevos: `backend/scripts/test-replacement.cjs`, `backend/test/replacement-runner.test.js` y `desktop/test/replacement-e2e.test.js`. Modificados: `package.json` (comando de prueba) y este README. No hay migraciones nuevas ni cambios en el código funcional de la aplicación.

El flujo quedó validado para un reemplazo manual autorizado, con las migraciones existentes 001–006 aplicadas. Para un equipo real, el administrador debe aprobar primero el destino exacto en el servidor, autorizar la sesión de la aplicación, detectar, revisar la vista previa y confirmar el reemplazo. Después puede ejecutar los diagnósticos manuales del nuevo y consultar el historial del anterior. Esta validación simulada no certifica las respuestas de un firmware real: esa comprobación requiere una acción manual posterior autorizada. No se consultaron equipos reales, no se modificaron credenciales operativas ni `.env`, no se activó monitoreo automático y no se realizó push.
## Etapa 6.1 — Monitoreo automático centralizado

El backend incorpora un programador de diagnósticos Hikvision independiente de Tauri. Mientras el proceso Node.js continúe ejecutándose, puede comprobar conexión/autenticación, HDD y señal de canales sin que Windows tenga abierta la aplicación. No ejecuta búsquedas de grabaciones, descarga videos, genera alertas ni descubre equipos nuevos.

### Activación y reinicios

Hay tres controles independientes, todos protegidos por la autorización administrativa existente:

1. Habilitación de la sucursal (`branches.enabled`).
2. Habilitación del DVR (`devices.enabled`) y su programación registrada en `device_monitoring`.
3. Activación explícita del programador de esa instancia del backend.

El intervalo inicial es **900 segundos / 15 minutos**, configurable entre 60 y 86400 segundos. La migración no habilita sucursales ni dispositivos y no crea programaciones para el inventario existente. Registrar o reemplazar un DVR tampoco lo habilita automáticamente.

**Cada proceso arranca pausado, incluso si la base conserva sucursales y dispositivos habilitados.** No existe una variable de entorno, opción del cliente ni registro persistido que reactive por sí solo el programador después de un reinicio. Un administrador debe volver a pulsar **Activar programador**. La activación queda auditada, pero esa auditoría nunca se utiliza para reactivar el proceso.

En Dispositivos, seleccionar un DVR y autorizar la sesión. En **Monitoreo automático centralizado**, usar **Consultar monitoreo** para obtener estado, intervalo, último intento, última verificación automática y próximo vencimiento guardado. Habilitar la sucursal y guardar el DVR con su intervalo son acciones separadas; no activan el programador. La activación y la pausa requieren confirmación explícita. Las fechas visibles usan `America/Asuncion` y PostgreSQL conserva sus timestamps.

El panel consulta el estado al solicitarlo, sin refrescos periódicos del cliente. La última verificación es una observación fechada, no video en vivo. El historial de diagnósticos incluye resultados **Manual** y **Automática**; las grabaciones mantienen su historial y ejecución manual independientes.

### Seguridad, límites y persistencia

- Reutiliza el adaptador y las alternativas ISAPI existentes. Antes de habilitar un DVR comprueba autorización del destino, disponibilidad de credenciales cifradas y CA, sin consultas al equipo; al ejecutar vuelve a validar el dispositivo, su permiso y las habilitaciones.
- El cliente solo envía IDs registrados y configuración validada. No puede agregar destinos autorizados, enviar IP para el programador ni establecer el origen automático de un diagnóstico manual. Se mantienen CORS con orígenes exactos, HTTPS administrativo remoto, protección SSRF y validación TLS.
- Se despacha como máximo un DVR por latido de 10 segundos en cada instancia, sin acumular una cola de intervalos vencidos. Cada instancia ejecuta una sola tarea automática a la vez. Los diagnósticos manuales y automáticos comparten el límite PostgreSQL global de **dos verificaciones** y el bloqueo por dispositivo.
- Se conserva el plazo total ISAPI de **20 segundos**, tiempo por solicitud de **4 segundos** y límite de respuesta de **256 KiB**. El adaptador realiza como máximo seis consultas lógicas GET entre identidad, canales y alternativas HDD; cada consulta admite solo la negociación de autenticación acotada del transporte existente. No consulta `/ISAPI/ContentMgmt/search` automáticamente.
- Un reclamo PostgreSQL atómico con `SKIP LOCKED` guarda un token, una reserva de 60 segundos y el próximo vencimiento **antes** de consultar el equipo. Otra instancia o un reinicio no vuelven a ejecutar inmediatamente el mismo vencimiento. Los bloqueos de sesión evitan consultas simultáneas con diagnósticos manuales, credenciales y reemplazos.
- Si el proceso cae después de reservar y antes de finalizar, no se recupera inmediatamente ese trabajo: se conserva el vencimiento adelantado y se espera el siguiente intervalo y una nueva activación administrativa. El historial interrumpido conserva sus fechas y no se convierte en un resultado satisfactorio. Una operación ocupada o un error tampoco produce reintentos inmediatos.
- Al cambiar el intervalo o repetir la configuración no se adelanta un vencimiento ya reservado. El intervalo nuevo se aplica a los reclamos siguientes. Deshabilitar sucursal/dispositivo impide las próximas ejecuciones; **Pausar programador** además solicita cancelar la consulta automática en curso.
- Los equipos reemplazados quedan excluidos. No se transfieren programaciones, habilitaciones ni credenciales al nuevo equipo. Los permisos revocados no pueden eludirse mediante la programación.

Los resultados principales se guardan en `checks` con `check_type='automatic_isapi'` y `details.source='automatic'`. Los resultados por canal e intentos también conservan su procedencia. Las comprobaciones manuales mantienen `manual_isapi` y sus datos históricos; no se reescriben. `monitoring_audit` registra las configuraciones y activaciones administrativas sin almacenar claves ni tokens. Los errores del programador se presentan mediante categorías genéricas, sin registrar excepciones crudas o destinos.

En una instalación con varias instancias Node, la activación/pausa pertenece a la instancia que recibió la solicitud; los reclamos y límites PostgreSQL son compartidos. Para administrar una instancia concreta, dirigir las solicitudes a esa instancia. Pausar una instancia no pausa otras que un administrador haya activado. La ejecución habitual con un solo servidor no requiere coordinación adicional.

### Migración y API

Nueva migración: **`007_automatic_monitoring.sql`**. Crea `device_monitoring` y `monitoring_audit`, con referencias y restricciones. Las migraciones 001–006 permanecen intactas. Durante el desarrollo se aplicó únicamente en PostgreSQL temporal independiente; no se migró la base operativa.

Endpoints administrativos, todos bajo `/api` y sin aceptar destinos ni parámetros adicionales:

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/monitoring/runtime` | Estado del programador de esta instancia |
| POST | `/monitoring/runtime` | Activar o pausar con confirmación explícita |
| GET | `/monitoring/devices/:id` | Estado de sucursal, dispositivo, intervalo e historial de programación |
| PATCH | `/monitoring/branches/:number` | Habilitar/deshabilitar la sucursal |
| PATCH | `/monitoring/devices/:id` | Habilitar/deshabilitar el DVR y configurar intervalo |

Los PATCH requieren `confirm: "CONFIGURE_MONITORING"`, `enabled` booleano y, para el DVR, `interval_seconds` entero. El POST requiere `enabled` booleano y `confirm: "ACTIVATE_AUTOMATIC_MONITORING"` o `"PAUSE_AUTOMATIC_MONITORING"`, según corresponda. Todos exigen la autorización administrativa existente; no se crearon credenciales nuevas para la aplicación.

### Procedimiento seguro de prueba

Desde la raíz, con los requisitos de PostgreSQL local, Edge y dependencias indicados en 5.14:

```powershell
npm.cmd run test:monitoring
```

En una ruta UNC también puede ejecutarse directamente:

```powershell
node backend/scripts/test-replacement.cjs
```

Se reutiliza el ejecutor aislado de 5.14: crea su propia instancia PostgreSQL y base aleatoria, excluye `.env`, aplica las migraciones solo allí y ejecuta **todas** las suites backend y frontend. No necesita conectarse al servidor PostgreSQL habitual. `TEST_POSTGRES_BIN`, `TEST_BROWSER_PATH`, `TEST_DEPENDENCY_ROOT` y `TEST_KEEP_REPLACEMENT_ARTIFACTS` conservan el comportamiento documentado en 5.14. La ejecución exitosa detiene y elimina la instancia temporal; no instala servicios ni modifica configuraciones operativas.

La prueba habilita únicamente sucursales/DVR ficticios y sustituye todo transporte ISAPI por respuestas simuladas. Adelanta vencimientos únicamente en esa base desechable para evitar esperar quince minutos. Comprueba arranque pausado, los tres controles, intervalos, persistencia del vencimiento y reserva, dos instancias concurrentes, bloqueo compartido manual/automático, autenticación fallida, destinos cambiados, equipos reemplazados, cancelación y ausencia de búsquedas de grabaciones o alertas. Edge recorre los formularios reales, consulta el historial automático y luego se cierra; se comprueba que el backend sigue verificando. No se abrió una ventana nativa Tauri nueva.

Resultado de validación: **224 pruebas backend y 114 frontend aprobadas: 338 en total, cero fallos, cancelaciones u omisiones**. Las migraciones anteriores y `.env` conservaron sus hashes originales.

Para una futura prueba administrada fuera de la suite, preparar primero un servidor y una base de pruebas independientes con destinos y transporte simulados; aplicar allí `npm.cmd run db:migrate`, iniciar `npm.cmd start` y abrir el cliente. Consultar el panel, configurar solo la sucursal y DVR ficticios, y activar el programador explícitamente. Cerrar el cliente no debe detener Node; reiniciar Node debe dejar el programador pausado hasta otra activación. No habilitar sucursales reales para repetir esta validación simulada.

### Archivos de esta etapa

Nuevos:

- `backend/src/monitoring/service.js` y `backend/src/routes/monitoring.js`.
- `database/migrations/007_automatic_monitoring.sql`.
- `frontend/js/monitoring-app.js`.
- `backend/test/monitoring.test.js`, `backend/test/monitoring.integration.test.js` y `desktop/test/monitoring.test.js`.

Modificados:

- `backend/src/app.js`, `backend/src/server.js`, `backend/src/diagnostics/service.js`.
- `frontend/index.html`, `frontend/js/inventory-app.js`, `frontend/js/diagnostics-app.js`.
- `desktop/test/replacement-e2e.test.js`, `backend/scripts/test-replacement.cjs`.
- `package.json` y este README.

No hay dependencias nuevas. No se consultaron DVR reales, no se activaron sucursales existentes, no se modificaron credenciales ni `.env`, no se implementaron alertas y no se realizó push. El desarrollo se detiene en esta etapa.
## Etapa 6.2 — Detección automática y gestión de incidencias

Los diagnósticos periódicos de 6.1 ahora pueden generar incidencias de **DVR sin conexión**, **HDD con falla confirmada** y **cámara sin señal**. La evaluación ocurre al guardar el diagnóstico automático, dentro de su misma transacción PostgreSQL y conservando los bloqueos y límites anteriores. No realiza consultas ISAPI adicionales.

### Confirmación, recuperación e historial

Cada problema tiene un contador persistente independiente por dispositivo y, para señal, por ID de canal. Se requieren **dos verificaciones automáticas consecutivas** con la misma falla para abrir una incidencia. Una vez abierta, dos verificaciones automáticas consecutivas satisfactorias la resuelven, aunque esté En seguimiento. Las comprobaciones manuales y las búsquedas de grabaciones no modifican estos contadores.

| Problema | Evidencia para confirmar falla | Evidencia de recuperación |
| --- | --- | --- |
| Conexión | El diagnóstico de identidad informa sin conexión o tiempo de espera de red agotado | Identidad normal y autenticación comprobada |
| HDD | Estado normalizado de falla explícita de al menos un disco, con consulta interpretable | Discos informados y todos explícitamente normales |
| Señal | El canal individual informa `no_video` | El canal informa `signal_present` o el estado normal compatible existente |

Autenticación rechazada, TLS no válido, consultas incompatibles, formatos inválidos y valores desconocidos no prueban daño físico. Una respuesta HDD vacía o `freeSpace=0` tampoco es una falla confirmada. Un resultado desconocido corta la secuencia de ese problema, sin abrir ni resolver su incidencia. La desconexión del DVR deja HDD y cámaras sin evidencia, en vez de abrir una cascada de fallas físicas. Un canal desconocido no impide evaluar otro con pérdida de señal confirmada.

Pausar una consulta automática en curso deja un diagnóstico interrumpido/sin verificar; su cancelación no cuenta como una desconexión. Un intento del programador que termina en error, ocupado o pausa también corta la secuencia antes del siguiente diagnóstico válido, aunque el fallo de configuración o permiso haya impedido crear un check. Un check incompleto, un cambio de destino o un salto en la secuencia procesada reinician la confirmación. No se reconstruyen incidencias desde diagnósticos históricos anteriores a esta etapa.

Los contadores y el cursor de procesamiento sobreviven a reinicios; un reinicio no crea otra incidencia ni reprocesa un check. La restricción única parcial en PostgreSQL impide dos incidencias automáticas activas para el mismo problema/dispositivo/canal. Si una falla vuelve después de resolver, se abre un episodio nuevo tras dos confirmaciones; el episodio anterior conserva su resolución y sus eventos.

Estados visibles: **Abierta**, **En seguimiento** y **Resuelta**, conservando los valores PostgreSQL `open`, `acknowledged` y `resolved`. El administrador puede pasar una incidencia activa a seguimiento, volverla a abierta o resolverla, con una nota opcional. Una resolución administrativa se registra como tal y no prueba recuperación física; reinicia los contadores para exigir dos fallas nuevas antes de abrir otro episodio. Una incidencia resuelta no se reabre ni pierde su historial.

Se conservan primera detección, última falla confirmada, apertura, resolución y actualizaciones. Los eventos registran apertura, repetición de falla, primera recuperación satisfactoria, recuperación confirmada y cambios administrativos, con fecha, estado y check de origen cuando corresponde. El check que abrió la incidencia no se sobrescribe. Las filas anteriores se distinguen como manuales y mantienen exactamente sus columnas, estados y fechas originales; no se inventan eventos ni fechas de detección para ellas.

Los DVR reemplazados quedan excluidos de nuevas evaluaciones, aperturas y recuperaciones automáticas. Sus incidencias y eventos continúan consultables y un administrador puede cerrar una incidencia histórica explícitamente. Los dispositivos nuevos tienen contadores y episodios propios; no heredan canales ni incidencias.

### Interfaz y API

La pestaña **Incidencias** está habilitada. Autorizar la sesión en **Dispositivos** y después abrir Incidencias. Se reutiliza la autorización en memoria; no se agregan credenciales ni almacenamiento local de tokens.

La lista muestra sucursal, DVR, canal, problema, origen, estado, última detección, apertura y resolución. Permite filtrar por sucursal, tipo de problema, estado y origen. La selección abre el detalle, su historial paginado y el formulario administrativo de estado. Los equipos reemplazados se identifican como históricos. Los mensajes diferencian carga, error, falta de autorización y lista vacía. Las fechas se muestran en horario de Paraguay mediante el formateador `America/Asuncion` existente; PostgreSQL conserva timestamps UTC.

Endpoints, todos con autorización administrativa y CORS exacto:

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/incidents` | Listar y filtrar; `limit` predeterminado 50, máximo 100; `offset` validado |
| GET | `/api/incidents/:id` | Consultar detalle sin modificarlo |
| GET | `/api/incidents/:id/events` | Consultar historial paginado |
| PATCH | `/api/incidents/:id/state` | Cambiar estado con confirmación explícita |

Filtros: `branch_number` (1–65), `type` (`connection`, `hdd`, `signal`, `manual`), `status` (`open`, `acknowledged`, `resolved`) y `origin` (`automatic`, `manual`). La escritura admite únicamente `confirm: "UPDATE_INCIDENT_STATE"`, `status` y `note` opcional de hasta 500 caracteres. No permite editar origen, dispositivo, canal, problema, fechas o autorización ISAPI. Se mantienen HTTPS administrativo remoto, validación de datos y errores sin detalles internos. La interfaz trata las notas como texto, sin interpretarlas como HTML.

### Migración y validación segura

Nueva migración: **`008_automatic_incidents.sql`**. Amplía `incidents` y crea `incident_events`, `incident_rules_state`, `incident_device_cursor` e `incident_evaluations`, con referencias, restricciones e índice de unicidad de problemas automáticos activos. No modifica habilitaciones, credenciales ni autorizaciones; tampoco ejecuta diagnósticos ni crea incidencias a partir del pasado. Las migraciones 001–007 permanecen intactas.

La migración se aplicó **exclusivamente en PostgreSQL de pruebas independiente**, no en la base operativa. Se verificó expresamente su aplicación sobre una incidencia anterior a 008: todas sus columnas, estado En seguimiento y fecha histórica conservaron sus valores.

Desde la raíz del proyecto:

```powershell
npm.cmd run test:incidents
```

En una ruta UNC también puede usarse:

```powershell
node backend/scripts/test-replacement.cjs
```

Se reutiliza el ejecutor aislado de 5.14/6.1 y sus requisitos: Node.js 22+, dependencias backend/desktop instaladas, binarios PostgreSQL locales y Edge. Crea su propia instancia PostgreSQL, base aleatoria y datos ficticios; excluye `.env` y reemplaza el transporte ISAPI por simulaciones. Ejecuta todas las pruebas backend y frontend, detiene y elimina la instancia temporal después de una ejecución exitosa. No se debe apuntar este procedimiento a `laplata_it_monitor`.

Opcionalmente, establecer `TEST_KEEP_REPLACEMENT_ARTIFACTS=1` solo en la sesión de pruebas para conservar registros y la captura `incidents-history.png` en el directorio temporal informado; la instancia queda detenida. Las opciones `TEST_POSTGRES_BIN`, `TEST_BROWSER_PATH` y `TEST_DEPENDENCY_ROOT` conservan el comportamiento documentado en 5.14. La validación en UNC utilizó una copia local de dependencias, ejecutando el código actual y verificando sus archivos críticos por SHA-256.

La prueba integral habilita únicamente datos ficticios en esa instancia y adelanta vencimientos solo allí. Edge recorre la interfaz real: confirma la incidencia del Canal 08 después de dos fallas, la pasa a seguimiento, aplica filtros, consulta eventos y comprueba recuperación después de dos éxitos. Mantiene la prueba de reemplazo y la continuación del backend al cerrar el cliente. No se abrió una ventana nativa Tauri nueva.

Las suites incluyen aislamiento manual/automático, fallas intermitentes, desconocidos entre muestras, autenticación, permisos ausentes, HDD explícitamente fallado/lleno/incompatible, desconexión sin cascada de cámaras, reinicio, idempotencia, competencia, duplicados, cierre administrativo, nuevos episodios y conservación de equipos reemplazados. Un fallo de escritura inyectado demuestra rollback conjunto de resultados y contadores sin dejar una incidencia incompleta; el check interrumpido sigue en el historial y el siguiente intento vuelve a exigir confirmación.

Resultado final: **239 pruebas backend y 119 frontend aprobadas: 358 en total, cero fallos, cancelaciones u omisiones**. Los hashes de `.env`, migraciones 001–007 y módulos de credenciales/autorización ISAPI permanecen sin cambios. No hay dependencias nuevas.

### Archivos de esta etapa

Nuevos:

- `database/migrations/008_automatic_incidents.sql`.
- `backend/src/incidents/evaluate.js`, `backend/src/incidents/service.js`, `backend/src/routes/incidents.js`.
- `frontend/js/incidents-app.js`.
- `backend/test/incidents.test.js`, `backend/test/incidents.integration.test.js`, `desktop/test/incidents.test.js`.

Modificados:

- `backend/src/diagnostics/service.js` y `backend/src/app.js`.
- `frontend/index.html` y `frontend/js/inventory-app.js`.
- `backend/test/monitoring.integration.test.js` y `desktop/test/replacement-e2e.test.js`.
- `backend/scripts/test-replacement.cjs`, `package.json` y este README.

El monitoreo conserva el arranque pausado y la activación administrativa explícita de 6.1. No se habilitaron sucursales o DVR operativos, no se consultaron equipos reales, no se ejecutaron búsquedas automáticas de grabaciones, no se enviaron notificaciones externas ni se aplicaron migraciones en la base operativa. No se modificaron credenciales, `.env` o autorizaciones ISAPI y no se realizó push. El desarrollo se detiene en la Etapa 6.2.
## Etapa 6.3 — Panel general de monitoreo

Se incorpora **Panel general** como pestaña principal, con indicadores, tabla de sucursales y consulta de DVR. El diseño conserva la identidad visual y se adapta a escritorio y móvil; las tablas tienen desplazamiento horizontal propio sin ensanchar la página.

El panel es **exclusivamente de consulta**: solo utiliza datos guardados en PostgreSQL. Abrirlo, actualizarlo, filtrar o seguir sus enlaces no ejecuta diagnósticos, ISAPI, búsquedas de grabaciones, registro de equipos, habilitaciones ni evaluaciones de incidencias. El programador conserva el arranque pausado y los controles administrativos de las etapas anteriores.

### Indicadores y estados

Los seis indicadores generales muestran sucursales registradas, DVR activos en inventario, DVR configurados para monitoreo, incidencias activas, cámaras con pérdida de señal observada y HDD con falla explícita observada. Los indicadores corresponden a **todo el inventario**, mientras que los filtros afectan la tabla de sucursales.

- **DVR activos** excluye equipos reemplazados; no equivale a DVR conectados.
- **DVR con monitoreo habilitado** cuenta la habilitación de sucursal/dispositivo y la programación existente. El estado del programador se muestra aparte: configurado no significa que esté ejecutándose. La respuesta incluye también cuántos pueden ejecutar monitoreo en la instancia que responde.
- **Incidencias activas** incluye Abiertas y En seguimiento, manuales y automáticas, incluso de equipos reemplazados. No se ocultan pendientes históricos ni se alteran para calcular indicadores.
- **Cámaras sin señal** y **HDD con falla confirmada** cuentan únicamente evidencia explícita del último diagnóstico general reciente y correspondiente a la configuración actual de cada DVR activo. Incluyen observaciones manuales fechadas; una observación no habilita monitoreo. Cero no descarta fallas en equipos sin verificar.

Se consulta el último check general `manual_isapi` o `automatic_isapi`. Los checks de grabaciones, canales e intentos secundarios no lo sustituyen. Si el último general quedó incompleto, no se recupera un Normal anterior para presentar el equipo como verificado. La firma del destino evita atribuir un resultado de otra IP/puerto/protocolo a la configuración actual; las direcciones usadas internamente para comprobar esa firma no se incluyen en la respuesta del panel.

La vigencia de una observación es dos intervalos configurados más 30 segundos, con mínimo de dos minutos; inicialmente son 30 minutos y 30 segundos. Fechas futuras, resultados antiguos, datos insuficientes o de otra configuración se consideran **Sin verificar**. Los estados de la interfaz son:

| Estado | Interpretación |
| --- | --- |
| Normal | Monitoreo efectivo en esta instancia, componentes comprobados satisfactoriamente y sin incidencias activas pendientes |
| Con problemas | Evidencia reciente de problema o incidencias activas pendientes; estas últimas no prueban por sí solas una falla física actual |
| Sin verificar | Evidencia insuficiente, incompleta, antigua o cobertura parcial de monitoreo |
| Monitoreo deshabilitado | No hay monitoreo efectivo para el ámbito mostrado, incluso si el programador está pausado |

En una sucursal con varios DVR, no se presenta Normal si quedan DVR sin cobertura o sin verificar. El detalle del panel distingue el estado del monitoreo del último resultado observado. Se muestran fecha, antigüedad, origen manual/automático, intervalo y motivo de falta de vigencia. Las fechas se formatean con `America/Asuncion`, sin cambiar los valores UTC de PostgreSQL.

Autenticación rechazada, TLS inválido, cancelación y cambios de configuración no se cuentan como fallas físicas. Un HDD lleno no se considera defectuoso. Las reglas y la detección ISAPI existentes permanecen intactas.

### Uso y actualización

1. Configurar el backend como en las etapas anteriores.
2. Usar **Autorizar sesión** en el panel: abre la autorización administrativa existente en Dispositivos. La clave sigue únicamente en memoria.
3. Volver a **Panel general** para consultar los datos guardados.
4. Filtrar por sucursal, estado e incidencias activas. El enlace de cantidad de DVR muestra la lista paginada de esa sucursal.
5. Seleccionar un DVR para abrir su detalle existente, o sus incidencias para abrir la pestaña Incidencias con filtro exacto de dispositivo. El enlace de incidencias de la sucursal permite consultar también pendientes de equipos reemplazados. El filtro de DVR es visible y puede quitarse.

**Actualizar panel** realiza una lectura manual. La actualización periódica, activada inicialmente en el panel, repite lecturas cada **30 segundos**. Se detiene al salir de la pestaña, ocultar la ventana/documento, cerrar autorización o destruir la interfaz; aborta respuestas pendientes y no permite que una respuesta anterior restaure información de otra sesión. Evita solicitudes superpuestas y aplica espera de hasta 120 segundos tras errores. Puede desmarcarse sin afectar el monitoreo del servidor. Actualizar PostgreSQL desde el panel no activa el programador.

La tabla de sucursales y la lista de DVR tienen paginación de 20 filas en la interfaz. La API admite hasta 50 filas por página. Los filtros se validan estrictamente y se presentan estados de carga, error y lista vacía; un error de actualización limpia los resultados para no mostrarlos como recién consultados.

### API de solo lectura y consultas

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/dashboard` | Indicadores generales, sucursales filtradas/paginadas y estado de la instancia |
| GET | `/api/dashboard/branches/:number/devices` | DVR activos de una sucursal, con observaciones y paginación |

Filtros del panel: `branch_number` (1–65), `state` (`normal`, `issues`, `unverified`, `disabled`), `incidents` (`active`, `none`), `limit` y `offset`. La ruta de DVR acepta únicamente paginación. No se admiten destinos, credenciales ni instrucciones de ejecución. No hay endpoints de escritura del panel.

Las rutas exigen la autorización administrativa existente, HTTPS remoto y CORS con orígenes exactos; responden `Cache-Control: no-store`. No exponen credenciales, sobres cifrados, respuestas ISAPI crudas, IP del DVR o detalles internos en errores. La lista de incidencias admite además `device_id` validado para los accesos exactos desde el panel; no cambia sus permisos ni operaciones de gestión.

Cada consulta del panel realiza **dos SELECT** dentro de una transacción `REPEATABLE READ READ ONLY`, para obtener un conjunto coherente de observaciones e incidencias. Se utilizan las tablas e índices existentes: un acceso al último diagnóstico por DVR y agregación de los campos normalizados necesarios, sin transferir respuestas completas ni recorrer todo el historial al cliente. La agrupación de sucursales está acotada por las 65 sucursales del esquema; las respuestas de sucursales y dispositivos están paginadas. No se almacenan estadísticas duplicadas ni nuevos estados en la base.

**No se requieren migraciones ni dependencias nuevas.** Las migraciones 001–008, las credenciales, autorizaciones ISAPI y los módulos de ejecución de diagnósticos, monitoreo y evaluación automática de incidencias no se modificaron.

### Validación segura

Desde la raíz del proyecto:

```powershell
npm.cmd run test:dashboard
```

Como alternativa para una ruta UNC:

```powershell
node backend/scripts/test-replacement.cjs
```

El comando reutiliza el ejecutor independiente de 5.14–6.2: crea PostgreSQL temporal con su propia base aleatoria, copia el código sin `.env` y ejecuta todas las pruebas backend y frontend. Requiere Node.js 22+, dependencias del proyecto y desktop, binarios PostgreSQL locales y Edge. No utiliza la base operativa. Conserva las opciones de sesión `TEST_POSTGRES_BIN`, `TEST_BROWSER_PATH`, `TEST_DEPENDENCY_ROOT` y `TEST_KEEP_REPLACEMENT_ARTIFACTS` documentadas anteriormente. En UNC se validó con una copia local de dependencias y hashes SHA-256 del código crítico.

Resultado: **250 pruebas backend y 124 frontend aprobadas: 374 en total, cero fallos, cancelaciones u omisiones**.

Las pruebas incluyen los cuatro estados, 65 sucursales ficticias, varios DVR, paginación, filtros compuestos, indicadores generales, equipos reemplazados, incidencias históricas, diagnóstico antiguo/incompleto, autenticación, separación de grabaciones, autorización y ausencia de datos sensibles. Comparan snapshots de las tablas antes y después de varias consultas para comprobar que no cambian.

Edge recorre la interfaz real y espera una actualización periódica completa de 30 segundos. Verifica los accesos al detalle y a las incidencias exactas del DVR, compara once tablas antes/después y comprueba que todas las solicitudes de esa fase son GET, no aumentan las llamadas del transporte ISAPI simulado y dejan el programador pausado. También comprueba la ausencia de desbordamiento de página a 390 píxeles de ancho. Las suites anteriores de monitoreo/reemplazo/incidencias mantienen sus activaciones controladas únicamente sobre fixtures desechables; el escenario del panel no activa nada.

Para inspeccionar capturas, ejecutar con `TEST_KEEP_REPLACEMENT_ARTIFACTS=1` en la sesión: el directorio temporal informado contiene `artifacts/dashboard-wide.png` y `artifacts/dashboard-mobile.png`, con datos ficticios y la instancia PostgreSQL detenida. En la validación se revisaron ambas capturas. No se abrió una ventana nativa Tauri nueva.

### Archivos de esta etapa

Nuevos:

- `backend/src/dashboard/service.js` y `backend/src/routes/dashboard.js`.
- `frontend/js/dashboard-app.js`.
- `backend/test/dashboard.test.js`, `backend/test/dashboard.integration.test.js` y `desktop/test/dashboard.test.js`.

Modificados:

- `backend/src/app.js` y `backend/src/incidents/service.js` (filtro de consulta por DVR).
- `frontend/index.html`, `frontend/css/styles.css`, `frontend/js/inventory-app.js` y `frontend/js/incidents-app.js`.
- `desktop/test/replacement-e2e.test.js` y `backend/scripts/test-replacement.cjs`.
- `package.json` y este README.

Se comprobaron sin cambios los hashes de 15 archivos protegidos: las ocho migraciones, `.env`, módulos de credenciales/destinos/autorización y los servicios de diagnóstico, programación y evaluación automática. No se consultaron DVR reales, no se modificaron configuraciones operativas, no se habilitaron sucursales o dispositivos operativos, no se alteraron históricos/incidencias ni se aplicaron migraciones en la base operativa. No se realizó push. El desarrollo se detiene en la Etapa 6.3.
## Etapa 6.3.1 — Monitoreo automático persistente

Esta sección reemplaza la regla de arranque siempre pausado descrita en las etapas 6.1–6.3. **Una instalación nueva continúa deshabilitada.** Solo después de una activación administrativa explícita se conserva el consentimiento global en PostgreSQL y se recupera al reiniciar el backend. Cerrar Tauri o detener ordenadamente Node.js no guarda una pausa global. La pausa administrativa sí persiste y afecta a todas las instancias conectadas a la misma base.

### Migración y autorización

Se agrega únicamente `database/migrations/009_persistent_monitoring.sql`. Crea la fila única `monitoring_control` con `enabled=false`, revisión cero y sin fecha de activación. No infiere consentimiento de los eventos de auditoría anteriores. Agrega revisión de la reserva y categoría del último bloqueo a `device_monitoring`, y detalles/eventos de ciclo de vida a `monitoring_audit`. Conserva las migraciones 001–008, habilitaciones existentes, históricos, autorizaciones y credenciales. No se aplicó a la base operativa.

Las rutas actuales siguen exigiendo autorización administrativa, HTTPS remoto y CORS exacto:

- `GET /api/monitoring/runtime`: estado persistido, estado efectivo de la instancia, motivo seguro, revisión y fecha de sincronización. Es de solo lectura; no activa ni despacha consultas.
- `POST /api/monitoring/runtime`: activación con `{"enabled":true,"confirm":"ACTIVATE_AUTOMATIC_MONITORING"}` o pausa con `{"enabled":false,"confirm":"PAUSE_AUTOMATIC_MONITORING"}`. Se conservan conjuntamente la configuración y su auditoría en una transacción; un fallo revierte ambas.
- Las habilitaciones de sucursal y DVR siguen siendo independientes y explícitas. La migración y el reinicio no habilitan equipos. El intervalo inicial sigue en **900 segundos**.

En el detalle de un DVR, **Activar programador** explica y confirma la persistencia; **Pausar programador** confirma la pausa global. Aunque una instancia esté bloqueada por seguridad, permite pausar un consentimiento habilitado si PostgreSQL y la autorización administrativa están disponibles. Si no se conoce el estado guardado, deshabilita ese control hasta actualizarlo. No se almacena autorización administrativa en el cliente.

### Estados y recuperación segura

| Estado | Significado |
| --- | --- |
| Deshabilitado | Aún no existe activación administrativa desde la migración 009 |
| Activo | Consentimiento habilitado y precondiciones globales disponibles en la instancia |
| Pausado | Pausa administrativa guardada; no se reanuda por reiniciar |
| Bloqueado | No puede comprobar PostgreSQL, la clave externa o la configuración de seguridad |
| Iniciando / detenido | Estado local del proceso; no modifica el consentimiento global |

El Panel general consulta el estado real del servidor y los resultados guardados, manteniendo sus lecturas periódicas sin iniciar ISAPI. Conserva fecha, antigüedad y horario de Paraguay. Activo no garantiza que todos los DVR tengan cobertura: siguen siendo necesarias habilitación de sucursal y dispositivo, modelo admitido, credenciales válidas y permiso ISAPI vigente.

Antes del despacho se comprueban PostgreSQL, la configuración administrativa, las listas de destinos y la clave externa. Antes de cada consulta automática se vuelven a validar consentimiento/revisión, reserva, habilitaciones, destino registrado/autorizado, credenciales y CA. Al finalizar se comprueba nuevamente que no haya una pausa o cambio de revisión. No se reanudan equipos reemplazados, retirados ni con permisos revocados. Un bloqueo se presenta con categorías seguras, sin IP, contraseñas, rutas de claves ni errores crudos. El bloqueo de un DVR por credenciales o destino queda además en su último intento, sin enviar consultas al equipo.

Si PostgreSQL está caído no puede guardarse una pausa: la operación informa error y requiere reintentar cuando se recupere. Durante la indisponibilidad no se inician nuevas consultas. La recuperación solo restaura un consentimiento previamente guardado; no equivale a una activación administrativa nueva. Una petición ya enviada al DVR puede terminar antes de advertir una pausa remota; no se envían los siguientes endpoints y su resultado interrumpido no confirma fallas físicas.

### Límites, concurrencia y auditoría

- Pulso del programador cada **10 segundos**, sin ejecutar inmediatamente al iniciar el backend.
- Demora inicial mínima de **10 segundos** y despacho compartido de un equipo cada **10 segundos** mediante `monitoring_control.next_dispatch_at`. No se reinician los vencimientos de todos los DVR ni se recupera cada intervalo omitido durante una caída.
- Se mantienen las reservas persistentes de **60 segundos**, los vencimientos individuales y `FOR UPDATE SKIP LOCKED`. Cada reserva registra la revisión del consentimiento; una pausa/reactivación invalida reservas de una revisión anterior.
- Se conservan el bloqueo asesor por DVR y los **dos cupos globales** PostgreSQL, compartidos con diagnósticos manuales. El límite de diagnóstico sigue en **20 segundos**, con los tiempos de espera y límites del transporte existentes.
- Las incidencias conservan las reglas de dos fallas automáticas confirmadas para abrir y dos verificaciones satisfactorias para resolver. Bloqueos, autenticación, estados desconocidos e interrupciones no confirman fallas físicas. No se modificó el evaluador de incidencias.
- Se auditan activaciones, pausas, cambios de sucursal/dispositivo, arranque de cada instancia, restauración, bloqueos, recuperación y cierre ordenado. Los eventos de arranque incluyen la fecha de inicio del proceso. Si PostgreSQL está caído, se conserva en memoria el primer bloqueo detectado y su fecha para auditarlo al recuperar conexión; un proceso terminado forzosamente durante esa caída no puede garantizar escribir ese evento pendiente.

El backend usa exclusivamente Node.js/PostgreSQL y no depende de Tauri. Está preparado para que un gestor de servicios Windows lance `node backend/src/server.js`, conserve las variables y dé acceso a la clave externa existente. Esta etapa **no instala un servicio**, no despliega ni modifica `.env`. Una parada del servicio conserva el consentimiento; para suspender futuras reanudaciones debe usarse antes la pausa administrativa.

### Pruebas aisladas y validación manual

Requisitos existentes: Node.js 22+, dependencias raíz y desktop, PostgreSQL local y Edge. No se agregaron dependencias. Desde la raíz:

```powershell
npm.cmd run test:monitoring:persistence
```

Alternativa para una ruta UNC:

```powershell
node backend/scripts/test-replacement.cjs
```

El ejecutor crea un clúster PostgreSQL temporal en loopback y una base de nombre aleatorio con guardas contra la base operativa. Copia el código sin `.env`, valida archivos críticos por SHA-256 y ejecuta todas las suites backend y escritorio con respuestas ISAPI simuladas. Al finalizar detiene PostgreSQL. Se conservan las opciones `TEST_POSTGRES_BIN`, `TEST_BROWSER_PATH`, `TEST_DEPENDENCY_ROOT` y `TEST_KEEP_REPLACEMENT_ARTIFACTS` de las etapas anteriores. Las activaciones de estas pruebas afectan exclusivamente a fixtures ficticios de esa base desechable.

Para validar de forma segura, usar primero ese comando: verifica estado inicial deshabilitado aun con auditorías antiguas, persistencia/reinicios, pausa entre instancias, ausencia de repetición antes del próximo vencimiento, límites de despacho, permisos revocados, retiro, pausa durante consultas, indisponibilidad de PostgreSQL/clave/seguridad y recuperación. Comprueba rollback si falla la auditoría, y apertura/resolución de incidencias a través de reinicios. Edge opera los botones reales, reinicia el backend conservando el puerto y comprueba la pausa/activación en el detalle y el Panel general. También comprueba que cerrar el navegador no detenga el motor. No se instala ni abre una nueva ventana Tauri para estas pruebas.

Para una instalación posterior autorizada:

1. Validar primero con la base desechable y conservar un respaldo de la base de destino. Detener **todas las instancias anteriores** antes de actualizar: los binarios antiguos no conocen el control persistente nuevo.
2. En el entorno de instalación autorizado, ejecutar el mecanismo habitual de migraciones (`npm.cmd run db:migrate`) únicamente contra la base de destino revisada. Este desarrollo no lo ejecutó contra la base operativa. Verificar que 009 deja el control global deshabilitado.
3. Iniciar el backend con su configuración segura existente (`npm.cmd start`). Confirmar en el panel que permanece Deshabilitado; no habilitar sucursales ni equipos como parte de la instalación.
4. Para una prueba con equipos simulados, utilizar el ejecutor aislado. Para un piloto real posterior, obtener autorización separada, revisar dispositivos/destinos/credenciales y habilitar expresamente solo esa sucursal y DVR. Confirmar luego la activación global desde la interfaz administrativa.
5. Comprobar última verificación, origen automático, intervalo y auditoría. Reiniciar el backend y verificar que recupera el consentimiento sin una ráfaga ni verificaciones duplicadas. Pausar desde la interfaz y reiniciar otra vez: debe continuar Pausado. Revisar recuperación de bloqueos antes de ampliar el alcance.

No se ejecutan búsquedas automáticas de grabaciones, notificaciones ni escaneos. Durante el desarrollo no se contactaron DVR reales, no se habilitaron sucursales/dispositivos operativos, no se cambiaron credenciales/.env y no se realizó push.

### Archivos de esta etapa

Creados:

- `database/migrations/009_persistent_monitoring.sql`.
- `backend/src/monitoring/control.js`.
- `frontend/js/monitoring-presentation.js`.
- `backend/test/monitoring-persistence.test.js` y `backend/test/monitoring-persistence.integration.test.js`.

Modificados:

- `backend/src/monitoring/service.js`, `backend/src/diagnostics/service.js` y `backend/src/routes/monitoring.js`.
- `backend/src/dashboard/service.js`, `backend/src/routes/dashboard.js`, `backend/src/app.js` y `backend/src/server.js`.
- `frontend/index.html`, `frontend/js/monitoring-app.js`, `frontend/js/dashboard-app.js` y `frontend/js/inventory-api.js`.
- `backend/test/monitoring.test.js`, `backend/test/monitoring.integration.test.js` y `backend/test/incidents.integration.test.js`.
- `desktop/test/monitoring.test.js` y `desktop/test/replacement-e2e.test.js`.
- `backend/scripts/test-replacement.cjs`, `package.json` y este README.
Resultado final de la Etapa 6.3.1: **392 pruebas aprobadas: 265 backend y 127 escritorio**, con cero fallos, cancelaciones u omisiones. La ejecución integral incluyó PostgreSQL temporal independiente, transportes DVR simulados y Edge real. Se revisó la captura `artifacts/monitoring-persistent.png` del panel después de recuperar la activación en un backend reiniciado. La instancia PostgreSQL temporal quedó detenida.

Se verificaron por SHA-256 **13 archivos protegidos sin cambios**: migraciones 001–008, `.env`, almacenamiento de credenciales, políticas de destinos/autorizaciones y evaluador de incidencias. El desarrollo se detiene en la Etapa 6.3.1.
## Etapa 6.4 — Notificaciones internas para Soporte IT

Se agrega una **campana de avisos** y una bandeja compartida por Soporte IT. La autorización administrativa actual utiliza una clave compartida, sin cuentas individuales: por eso marcar un aviso como leído actualiza su lectura para todos los administradores. No se guarda lectura, credenciales ni autorización en Tauri; PostgreSQL conserva los avisos y sus fechas de lectura después de cerrar la aplicación o reiniciar el backend.

### Origen, alcance e historial

La nueva migración `010_internal_notifications.sql` agrega:

- `notification_incident_scope`: registra exclusivamente incidencias automáticas creadas después de instalar la migración.
- `notifications`: un aviso único por `incident_events.id`, con sucursal, nombre del dispositivo, canal si corresponde, problema, transición, estado en ese momento, fecha y lectura.
- `notification_read_audit`: auditoría de cada cambio efectivo a leído, indicando aviso, acción individual/conjunta, actor administrativo y fecha.
- Índices de historial, filtros y no leídas, y triggers de inserción de incidencia/evento.

**No se importan incidencias/eventos anteriores ni se notifican cambios posteriores de esas incidencias históricas.** Esa exclusión explícita evita que la instalación dispare una bandeja de pendientes antiguos. Sus históricos permanecen en Incidencias. Una nueva incidencia automática creada después de la migración sí podrá generar avisos.

Los triggers generan avisos únicamente desde transiciones reales registradas por la Etapa 6.2:

- `opened`: apertura confirmada por las reglas existentes, después de dos fallas automáticas consecutivas.
- `status_changed`: cambio efectivo de estado de una incidencia automática, incluido En seguimiento y resolución administrativa.
- `recovered`: resolución confirmada después de dos verificaciones automáticas satisfactorias.

`failure_observed` y `recovery_pending` no notifican. Un diagnóstico por sí solo no crea avisos, las incidencias manuales no notifican y repetir un estado administrativo no genera otro evento. La restricción única por evento y las transacciones/bloqueos actuales impiden duplicación ante llamadas concurrentes y reinicios. La inserción del aviso forma parte de la misma transacción del evento: si falla, no queda un aviso huérfano ni se pierde silenciosamente una transición confirmada. No se agregó un proceso que vuelva a recorrer eventos históricos.

Los datos del aviso son una instantánea de la transición, no el estado actual en vivo del equipo. Un aviso de apertura conserva Abierta aunque su incidencia posteriormente se resuelva; el enlace **Ver incidencia** abre el detalle actual y todo su historial. No se alteran las reglas de detección, diagnósticos, señal, HDD, grabaciones ni reemplazo de DVR.

### Interfaz y consulta periódica

La campana aparece junto al indicador de etapa. Tras autorizar la sesión en Dispositivos o desde Panel general, consulta el contador y el historial. Al pulsarla se abre la bandeja; no es necesario ejecutar un diagnóstico. Incluye:

- Tipos diferenciados por texto y color: conexión, HDD y señal de cámara. Las recuperaciones se muestran en verde como **Recuperación confirmada**. Una resolución administrativa se identifica expresamente y no afirma recuperación física.
- Sucursal, DVR, canal, transición/estado, fecha y lectura; fechas en `America/Asuncion` y formato legible. PostgreSQL conserva UTC.
- Filtros por sucursal, tipo, leída/no leída y fechas civiles desde/hasta de Paraguay. El último día es inclusivo en la interfaz; se envían límites UTC `[desde, hasta)` a la API, independientes de la zona horaria de Windows.
- Paginación de 20 avisos por página, lista vacía, carga, error y actualización manual. El contador de no leídas es global, aunque la lista esté filtrada.
- **Marcar leída** y **Marcar todas como leídas**. Todas se refiere a la bandeja completa, incluidos avisos fuera del filtro. Un aviso insertado después del inicio de esa operación permanece sin leer. Abrir la bandeja o una incidencia no marca avisos automáticamente.

Las consultas periódicas son GET cada **30 segundos**, aun estando cerrada la bandeja, mientras la aplicación esté visible y haya autorización administrativa. No consultan DVR ni ejecutan ISAPI, monitoreo o búsquedas de grabaciones. No se superponen; se suspenden al ocultar la ventana/documento, cerrar autorización o destruir la interfaz. Ante errores, el contador pasa a «—», se limpia la lista y se aplica espera de 60/120 segundos. Al volver a mostrar la ventana se actualiza. Respuestas pendientes de otra sesión/backend no restauran datos ni controles.

El backend genera y conserva avisos aunque Tauri esté cerrado, siempre a partir de eventos nuevos que las funcionalidades existentes registren. La campana no muestra avisos del sistema operativo ni envía mensajes fuera de la aplicación.

### API y seguridad

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/notifications` | Historial paginado y contador global de no leídas |
| PATCH | `/api/notifications/:id/read` | Marcar un aviso con `{"confirm":"READ_NOTIFICATION"}` |
| PATCH | `/api/notifications/read-all` | Marcar toda la bandeja con `{"confirm":"READ_ALL_NOTIFICATIONS"}` |

Filtros GET: `branch_number` (1–65), `type` (`connection`, `hdd`, `signal`), `read` (`read`, `unread`), `from`/`to` (ISO UTC con `Z`), `limit` (1–100, predeterminado 20) y `offset`. No se aceptan destinos, credenciales, fechas arbitrarias de lectura ni campos adicionales. Las rutas PATCH no admiten parámetros de consulta.

Todas las rutas exigen autorización administrativa existente, HTTPS para administración remota, CORS con orígenes exactos y `Cache-Control: no-store`. Las respuestas no contienen IP de DVR, credenciales, sobres cifrados, destinos, URI de reproducción ni excepciones internas. Los textos se insertan en el DOM como texto, sin interpretar HTML.

Las lecturas de historial usan una transacción `REPEATABLE READ READ ONLY` para mantener lista, total y contador coherentes. Las actualizaciones de lectura y su auditoría son atómicas e idempotentes: marcar nuevamente un aviso leído devuelve cero cambios y no duplica auditoría. La auditoría identifica al administrador compartido de la autorización actual; no atribuye acciones a personas sin cuentas individuales. No hay endpoints para fabricar, borrar o reenviar notificaciones.

### Validación e instalación segura

No se agregaron dependencias. Se mantienen Node.js 22+, PostgreSQL local, las dependencias raíz/desktop y Edge. Para ejecutar todas las pruebas con base independiente:

```powershell
npm.cmd run test:notifications
```

Alternativa para rutas UNC:

```powershell
node backend/scripts/test-replacement.cjs
```

El ejecutor crea un clúster PostgreSQL temporal con base aleatoria en loopback, valida que no sea la operativa, copia el código sin `.env`, comprueba SHA-256 de los archivos críticos y ejecuta las suites backend y escritorio. Todas las respuestas de DVR son simuladas; las habilitaciones de prueba afectan solo a fixtures desechables. PostgreSQL de pruebas se detiene al finalizar. Las opciones de sesión `TEST_POSTGRES_BIN`, `TEST_BROWSER_PATH`, `TEST_DEPENDENCY_ROOT` y `TEST_KEEP_REPLACEMENT_ARTIFACTS` siguen disponibles como en las etapas anteriores.

Las pruebas verifican exclusión de históricos, origen automático, reglas 2/2, ausencia de repetidos mientras persiste una falla, seguimiento concurrente, recuperación, tipos conexión/HDD/señal, filtros/fechas/paginación, lectura persistente, auditoría e idempotencia entre instancias. Prueban rollback de eventos y de lectura cuando falla la auditoría, y que las consultas no alteren diagnósticos/incidencias ni expongan datos sensibles. Las pruebas de interfaz cubren contador, colores/textos, fechas de Paraguay, navegación, autorización, consultas periódicas, sesión cancelada y estados vacío/error. Edge recorre la interfaz real con API y PostgreSQL desechable, espera un pulso real de actualización, marca avisos, filtra, abre la incidencia y vuelve a cargar la aplicación para comprobar la lectura conservada.

Instalación posterior autorizada:

1. Ejecutar primero la validación aislada y respaldar la base de destino. Si el monitoreo global ya tiene consentimiento persistido y se desea mantenerlo detenido durante mantenimiento, pausarlo administrativamente antes de parar todas las instancias del backend.
2. En el entorno autorizado y contra la base revisada, usar el mecanismo habitual `npm.cmd run db:migrate` para aplicar 010. **No se aplicó a la base operativa durante este desarrollo.** Se necesitan los permisos habituales de migración; el rol del backend debe poder insertar en las nuevas tablas de avisos/ámbito y consultar/actualizar lectura/auditoría.
3. Reiniciar el backend (`npm.cmd start`) y abrir la aplicación existente. La migración no cambia el estado global persistido, habilitaciones de sucursal/dispositivo, credenciales ni permisos ISAPI. Una activación global previamente autorizada conserva la recuperación de 6.3.1; no hay una activación nueva por instalar notificaciones.
4. Autorizar la sesión administrativa y abrir la campana: inicialmente estará vacía y los incidentes anteriores no generarán avisos. No habilitar equipos reales como parte de esta validación; el comando de pruebas reproduce aperturas, seguimiento y recuperaciones con DVR simulados.
5. Comprobar lectura individual/conjunta, contador global, filtros, enlace a la incidencia y persistencia al cerrar/reabrir el cliente. Con `TEST_KEEP_REPLACEMENT_ARTIFACTS=1`, revisar la captura `artifacts/notifications-history.png` informada por el ejecutor.

No se envían correos, mensajes externos ni push; no se activó monitoreo operativo ni se consultaron DVR reales. No se modificaron `.env`, credenciales o autorizaciones ISAPI y no se realizó push.

### Archivos de esta etapa

Creados:

- `database/migrations/010_internal_notifications.sql`.
- `backend/src/notifications/service.js` y `backend/src/routes/notifications.js`.
- `backend/test/notifications.test.js` y `backend/test/notifications.integration.test.js`.
- `frontend/js/notifications-app.js` y `desktop/test/notifications.test.js`.

Modificados:

- `backend/src/app.js`.
- `frontend/index.html`, `frontend/css/styles.css`, `frontend/js/inventory-app.js` y `frontend/js/incidents-app.js`.
- `desktop/test/monitoring.test.js` (indicador de etapa) y `desktop/test/replacement-e2e.test.js`.
- `backend/scripts/test-replacement.cjs`, `package.json` y este README.
Resultado final: **413 pruebas aprobadas: 279 backend y 134 escritorio**, cero fallos, cancelaciones u omisiones. Incluyen PostgreSQL temporal independiente, DVR simulados y Edge real. Se revisó la captura `notifications-history.png`, con apertura/seguimiento/recuperación, lectura persistida y diseño sin desbordamiento de página a 390 píxeles. El clúster temporal quedó detenido.

Se comprobaron por SHA-256 **18 archivos protegidos sin cambios**: migraciones 001–009, `.env`, módulos de credenciales/destinos/autorización, diagnósticos, control/programador persistente y servicios de evaluación/gestión de incidencias. No se aplicó ninguna migración a la base operativa, no se consultaron DVR reales ni se realizaron habilitaciones operativas. El desarrollo se detiene en la Etapa 6.4.
## Etapa 6.5 — Backend preparado como servicio Windows

Se incorpora una entrada **separada** para el servicio Windows, `backend/src/windows-service/entry.js`. El arranque habitual `npm start` y `backend/src/server.js` quedan intactos; la instancia que monitorea sucursal 22 no se detuvo, reemplazó ni administró durante este trabajo. No se modificó Tauri ni su comunicación actual. No se encontró una marca adicional 6.4.1 en la documentación/código revisados; se conservó íntegramente el estado existente de incidencias, monitoreo persistente y notificaciones.

El procedimiento completo de instalación, mantenimiento PowerShell, actualización y reversión está en [deployment/windows/README.md](deployment/windows/README.md). Incluye un modo **Plan** sin cambios, instalación que deja el servicio detenido, inicio/parada/reinicio/desinstalación explícitos y cambio de release con servicio detenido. No ejecuta migraciones ni borra base, historial, secretos, código o logs.

Se propone **WinSW 2.12.0 x64**, del [repositorio oficial winsw/winsw](https://github.com/winsw/winsw/releases/tag/v2.12.0), con licencia MIT; procedencia y justificación documentadas previamente en [THIRD-PARTY.md](deployment/windows/THIRD-PARTY.md). No se descargó, incorporó ni ejecutó el binario. Un despliegue autorizado deberá aportar una copia aprobada y un SHA-256 de referencia. La configuración preparada usa LocalService y SID propio, inicio automático retrasado, recuperación limitada y rotación de logs. No utiliza LocalSystem ni contraseñas Windows en el XML.

El servicio requiere un release **local NTFS**, sin `.env`, configuración/secretos externos bajo ACL restringida, la misma AES existente fuera del código, certificados HTTPS y rol PostgreSQL sin superusuario, DDL ni permisos de borrado. La configuración externa tiene una lista cerrada de variables; no usa secretos en argumentos. Los archivos de ejemplo contienen solo marcadores y no cambian la configuración operativa.

La nueva entrada expone **GET `/api/service/health`**, con HTTPS y autorización administrativa, para disponibilidad PostgreSQL/seguridad/programador; no cambia `/api/health` ni los endpoints existentes. Emite registros JSON sanitizados de ciclo de vida y disponibilidad. Un fallo de base o clave impide nuevas consultas y se informa mediante categorías seguras. Conserva los controles de activación persistente, habilitaciones, destinos/credenciales, bloqueos, cupos, vencimientos e historial de las etapas anteriores. No activa nuevas sucursales ni inicia búsquedas automáticas de grabaciones.

### Comprobación segura

```powershell
npm.cmd run test:windows-service
# En ruta UNC también: node backend/scripts/test-replacement.cjs
```

El comando crea PostgreSQL independiente, aplica las migraciones existentes únicamente allí y usa DVR simulados. Incluye HTTPS real en puertos efímeros, fallos/recuperación, reinicios del ciclo de vida del backend, instancias concurrentes, un rol runtime limitado, entrada real fallida sin configuración y parser/Plan de PowerShell sin SCM. Conserva todas las pruebas anteriores y Edge real. No registra servicios, ejecuta WinSW/sc.exe, cambia ExecutionPolicy ni consulta equipos reales. Las claves/certificados `service-test-*` son exclusivamente fixtures públicos de prueba, no credenciales productivas.

**Dependencias:** no hay nuevas dependencias npm. Para el despliegue posterior: Windows/PowerShell y Node.js compatibles, WinSW aprobado con su runtime .NET correspondiente, PostgreSQL central y certificados válidos. **Migraciones nuevas: ninguna.**

Antes de autorizar producción sigue siendo necesario validar en una VM Windows: registro SCM, LocalService/SID/ACL reales, parada CTRL+C de WinSW/Node, recuperación de proceso y arranque tras reiniciar Windows sin iniciar sesión. Estas comprobaciones no se simulan como si se hubiera instalado el servicio. La actualización usa un release nuevo y conserva el anterior para reversión; no modifica automáticamente esquema, AES, autorizaciones ni configuración de monitoreo. No ejecutar la instalación en el servidor definitivo ni cambiar la instancia actual hasta autorizar el corte.

### Archivos de esta etapa

Creados:

- `backend/src/windows-service/environment.js`, `runtime.js` y `entry.js`.
- `deployment/windows/ServiceTools.psm1`, `Manage-Service.ps1` y `Test-ServiceHealth.ps1`.
- `deployment/windows/service-config.example.json`, `backend.env.template`, `THIRD-PARTY.md` y `README.md`.
- `backend/test/windows-service.test.js` y `backend/test/windows-service.integration.test.js`.
- `backend/test/fixtures/service-test-cert.pem` y `service-test-key.pem` (ficticios, excluidos del release).

Modificados:

- `backend/scripts/test-replacement.cjs` (copia/verificación de nuevos archivos y despliegue para pruebas).
- `package.json` (comando `test:windows-service`).
- `.gitignore` (artefactos de despliegue privados; excepciones exactas para los dos PEM ficticios).
- Este README.
Resultado final de la Etapa 6.5: **427 pruebas aprobadas —293 backend y 134 escritorio—**, sin fallos, cancelaciones u omisiones. Se ejecutaron PostgreSQL independiente, HTTPS local con CA de prueba explícita, DVR simulados, rol PostgreSQL runtime limitado y la suite integral de Edge. Las pruebas PowerShell validaron parser/Plan sin SCM ni cambios. El clúster de pruebas quedó detenido. Los 22 archivos protegidos verificados por SHA-256 siguen intactos, incluidos `.env`, migraciones 001–010, arranque actual, API, credenciales/autorizaciones y servicios de diagnóstico/monitoreo/incidencias.

No se descargó/instaló/ejecutó WinSW ni se registró un servicio. No se detuvo o reemplazó la instancia de sucursal 22, no se consultaron DVR reales, no se modificaron habilitaciones/configuración operativa ni se aplicaron migraciones operativas. No se realizó push. La preparación se detiene en esta etapa; la validación SCM en VM y el despliegue definitivo requieren una autorización posterior.
## Etapa 6.5.1 — Conexión y preparación de VM

Destino autorizado `10.0.111.9`, comprobado el 31/10/2026 (America/Asuncion). RDP/3389 accesible, con una conexión TCP establecida y acceso autenticado confirmado por el usuario. SSH/22 y WinRM/5985/5986 no aceptaron conexiones; no se habilitaron servicios ni se cambiaron políticas/firewall. Se usó mstsc con diálogo interactivo y modo público, sin pasar ni guardar contraseñas. Codex no dispone de control visual de RDP; el inventario se obtuvo con consultas PowerShell de solo lectura ejecutadas por el usuario dentro de la VM.

Resultado: Windows 10 Pro 10.0.19045 x64; PowerShell 5.1.19041.6456; sesión elevada; .NET Framework Release 533325 (4.8.1); Edge disponible. Node no está en PATH ni en su ubicación estándar; PostgreSQL no se detectó en C:\Program Files\PostgreSQL. No existe el proyecto C:\Proyectos\la-plata-it-monitor dentro de la VM ni el servicio LaPlataITMonitor. Las variables ambientales SQL/ISAPI consultadas no están configuradas en esa sesión. Esto no certifica configuraciones externas no auditadas.

El plan de laboratorio y las limitaciones están en [VM-6.5.1.md](deployment/windows/VM-6.5.1.md), con inventario no sensible en [VM-6.5.1.inventory.json](deployment/windows/VM-6.5.1.inventory.json). Se agregó `deployment/windows/Test-VmPrerequisites.ps1`, solo lectura y validado sintácticamente, para completar futuras comprobaciones sin SQL/ISAPI ni lectura de .env.

Pendiente antes de instalar: Node.js compatible x64, release limpio, binarios PostgreSQL de pruebas sin servicio, HTTPS y secretos ficticios de laboratorio, WinSW aprobado con hash y ejecución de la suite aislada dentro de la VM. No se instalaron servicios/software, no se modificaron redes/seguridad, credenciales/.env, bases o DVR reales, ni se detuvo la instancia de sucursal 22. No se realizó push.
## Etapa 6.5.2 — Paquete manual para VM

Guía completa, comenzando por Node.js: [deployment/windows/VM-6.5.2.md](deployment/windows/VM-6.5.2.md). El paquete se genera con `npm run build:vm-lab` en una salida nueva `artifacts/la-plata-vm-652`. Incluye backend limpio y dependencias de producción offline, migraciones existentes, copias exactas de las herramientas de servicio y un laboratorio separado; excluye frontend, Tauri, pruebas, .env y secretos. No contiene instaladores externos ni WinSW sin aprobación.

Archivos nuevos: `backend/scripts/build-vm-lab.cjs`, `backend/test/vm-lab-bundle.test.js`, `deployment/windows/lab/Lab.ps1`, `LabCertificate.psm1`, `lab.cjs` y `deployment/windows/VM-6.5.2.md`. Modificados: `backend/scripts/test-replacement.cjs`, `package.json`, `.gitignore` y este README. No se modificaron módulos de producción ni scripts existentes de administración del servicio. No hay migraciones ni dependencias npm nuevas.

`npm run test:vm-lab` ejecuta la suite aislada existente, incluyendo las nuevas pruebas integrales del paquete. Resultado: **435 pruebas aprobadas (301 backend, 134 escritorio), sin fallos ni omisiones**. Se comprobó con PostgreSQL independiente, HTTPS y secretos ficticios, diagnósticos simulados, incidencias, notificaciones, reinicio del backend y Edge. El servicio real se valida posteriormente en la VM: LocalService/SID/ACL, WinSW 2.12.0, recuperación, cierre de sesión y reinicio Windows. No se ejecutaron instalaciones ni cambios en esa VM.

Requisitos externos manuales: Node.js x64 22.x aprobado; binarios PostgreSQL x64 de laboratorio (validado con 18); WinSW 2.12.0 x64 oficial con SHA-256 aprobado; PowerShell 5.1 elevado y .NET 4.8.1 ya disponibles. Los hashes de Node/PG/WinSW deben aprobarse por un canal independiente. Los certificados, AES y credenciales se generan nuevos y ficticios dentro del laboratorio; no se transfieren secretos reales. El servicio permanece sin dispositivos y con monitoreo deshabilitado; la simulación usa otro esquema efímero y transporte en memoria. No se modificaron .env, configuraciones operativas, credenciales, autorizaciones, datos históricos ni el backend de sucursal 22. No se hizo push.
## Etapa 6.5.5 — Preparación Linux, sin despliegue

Arquitectura, checklist, instalación futura, actualización/reversión y corte coordinado: [deployment/linux/README.md](deployment/linux/README.md). Evidencia y límites: [VALIDACION.md](deployment/linux/VALIDACION.md).

Se prepararon unidad systemd dedicada, namespace de journal, virtual host Nginx independiente con validación TLS hacia 127.0.0.1:8443, plantillas externas de secretos, SQL de roles/base exclusivos y herramientas manage/health/migrate/backup. El servicio se instala detenido; no se habilita ni activa monitoreo automáticamente. Backup CMS y restauración solo en base aislada, sin limpieza del historial.

Comandos locales: `npm run test:linux`, `npm run build:linux` y `node deployment/linux/manage.cjs plan artifacts/la-plata-linux-655`. El build exige salida nueva, reutiliza el armado limpio del paquete Windows y fija dependencias de producción offline.

Archivos creados: `deployment/linux/` (unidad, políticas, herramientas, plantillas y documentación), `backend/scripts/build-linux.cjs`, `backend/test/linux-deployment.test.js` y `linux-deployment.integration.test.js`. Modificados: `backend/scripts/build-vm-lab.cjs` (función compartida), `backend/scripts/test-replacement.cjs` (integridad de copia), `package.json` y este README. No se añadieron dependencias npm ni migraciones de aplicación.

Resultado: 447 pruebas aprobadas (313 backend y 134 escritorio), cero fallos/omisiones. Se ensayaron PostgreSQL temporal, SQL de permisos, DVR simulado de 16 canales, backup cifrado y restauración con historial/AES ficticia, HTTPS y Edge. Los 96 archivos protegidos permanecieron intactos, incluidos .env, backend, frontend, migraciones y herramientas Windows existentes. Pendiente: laboratorio Ubuntu24/Node24/PG16, systemd/Nginx reales, capacidad y corte autorizado. No se conectó al candidato, modificó el backend operativo ni se realizó push.

## Etapa 6.5.6 — Auditoría y ensayo nativo preparado

Informe: [deployment/linux/VALIDACION-656.md](deployment/linux/VALIDACION-656.md). Ejecución autorizada y limpieza: [deployment/linux/lab/README.md](deployment/linux/lab/README.md). El ZIP655 original sigue intacto; su SHA-256 y 883 archivos de manifiesto se verificaron. El release contiene 865 archivos y no incluye .env, UI, fixtures, claves ni addons nativos.

Nuevo sidecar: `npm run build:linux-lab` genera una salida nueva `artifacts/la-plata-linux-656-lab` con el bundle655 verificado, pruebas portables y un lanzador no-root. No se copian PEM/AES existentes: genera material ficticio por ejecución. El guard de red limita Node a loopback/puertos altos y rechaza destinos DVR, DNS arbitrario, 5432/3000 y el candidato. No instala servicios ni modifica el host.

Se corrigieron rutas y nombres de ejecutables solo en la prueba Linux de PostgreSQL, se excluyó lab de futuros paquetes productivos y se agregaron pruebas/manifest del sidecar. No se cambió backend/src, frontend, migraciones, .env ni credenciales. Resultado local: **455 pruebas aprobadas, 321 backend y 134 escritorio**, cero fallos/omisiones; PostgreSQL temporal y DVR simulados, con Edge.

**Pendiente: ejecutar en Ubuntu24/Node24/PG16 independiente.** Los tests locales no certifican compatibilidad nativa ni capacidad. WSL no está operativo y no se encontró Docker en el puesto. No se conectó ni modificó 10.0.111.140 ni se realizó push. El ensayo rechaza root y señales del candidato y no configura Nginx/systemd; requiere identificación manual del laboratorio y aprobación de sus prerrequisitos.
## Etapa 6.5.8 — Plan permanente Ubuntu, sin instalar

Plan/control de cambios: [deployment/linux/production-658/README.md](deployment/linux/production-658/README.md). Propuestas systemd/slice, Nginx de commissioning, límites SQL, verificador de kernel readonly y gate de arranque vacío están en esa carpeta. [Validación](deployment/linux/production-658/VALIDACION-658.md): 462 pruebas aprobadas (328 backend, 134 escritorio), sin fallos/omisiones, en el puesto con PostgreSQL temporal y DVR simulados.

La slice limita en conjunto backend/journal/backup a 50% de una CPU, 768MiB y 192 tareas; el backend a 25%, 512MiB y 128 tareas, sin swap. Son límites propuestos, no aplicados ni mediciones. El runtime Node24 sería exclusivo del monitor; no se actualiza Node global ni Soporte IT. Inicialmente todo queda detenido/deshabilitado y, tras un start autorizado, globalfalse, inventario vacío, API de consulta y red loopback. No hay scripts de activación ni instalación nuevos ejecutados.

**Instalación compartida no aprobada.** El trabajo de PostgreSQL/Nginx compartidos queda fuera de la slice, falta evidencia nativa/margen actual y el presupuesto31GiB no incluye WAL/temporales/reserva. Se recomienda una instancia Ubuntu independiente para monitor/PostgreSQL. No usar el instalador6.5.5 --apply para este diseño ni ejecutar el laboratorio6.5.6 en producción. No se generó un nuevo ZIP instalable, modificaron servicios/secretos/migraciones/instancia22 ni se hizo push.

Comando local sin efectos: `node deployment/linux/production-658/check-limits.cjs proposal`. Las condiciones y cambios futuros exactos se revisan antes de cualquier autorización; el verificador nunca sustituye esa aprobación.
## Retiro reversible de Soporte IT — plan preparado

El usuario informó que Soporte IT no está en uso por ahora. Se preparó un [plan de baja reversible](deployment/linux/retiro-soporte/README.md) y un [acta/checklist](deployment/linux/retiro-soporte/ACTA.md), sin ejecutar cambios. Incluye inventario pendiente, respaldo inicial/final y restauración, mantenimiento de ambos sitios, desactivación futura acotada del backend, preservación de PostgreSQL/datos/secretos y reversión. El monitor22 queda fuera del alcance.

No se borrarán datos ni se presume espacio liberado por conservarlos. La desactivación futura requiere autorización explícita y recuperación comprobada; no implica aprobación automática de la instalación6.5.8. No se conectó al servidor ni se hicieron cambios operativos o push.
## Etapa 6.5.9 — validación previa al retiro de Soporte IT

[Informe y procedimiento de auditoría](deployment/linux/retiro-soporte/VALIDACION-659.md). Se prepararon una auditoría de metadatos por SSH, su lanzador y cinco pruebas de ocultación de secretos/configuración. No se autoriza la baja: faltan inventario actual revisado, dependencias resueltas y respaldo/restauración funcional comprobados. No se ejecutan cambios operativos, respaldos ni restauraciones en esta etapa.

## Etapa 6.5.10 — paquete Ubuntu preparado, sin instalación

[Entrega y bloqueos](deployment/linux/production-6510/README.md), [transferencia/instalación futura y rollback](deployment/linux/production-6510/INSTALLATION.md), [validación](deployment/linux/production-6510/VALIDACION.md). Soporte IT retirado según confirmación del usuario; datos y respaldos preservados. Paquete limpio en artifacts/la-plata-linux-6510.zip, sin frontend, Tauri, secretos ni instalador antiguo. 472 pruebas aprobadas (338 backend, 134 escritorio), con PostgreSQL temporal y DVR simulados.

No se instaló ni conectó al servidor. Instalación pendiente de capacidad (31 GiB más reserva frente a unos 28 GB disponibles), validación nativa, DNS/TLS, almacenamiento y autorización. No hay migraciones nuevas ni cambios funcionales. Builder local: `node backend/scripts/build-linux-6510.cjs artifacts/la-plata-linux-6510-OTRA-SALIDA`; la salida debe ser nueva y su nombre comenzar con la-plata-linux-6510. Verificador incluido: `node linux/production-6510/verify.cjs RUTA_DEL_BUNDLE`. La preparación no activa monitoreo.
Informe del ZIP final portable y SHA verificado: [artifacts/la-plata-linux-6510.REPORT.md](artifacts/la-plata-linux-6510.REPORT.md). Se comprobó además la regresión de compresión portable (6 casos aprobados en la prueba específica).

## Etapa 6.5.11 — espacio ampliado y transferencia preparada

[Informe, presupuesto y siguiente comando](deployment/linux/production-6511/README.md). Los 65 GB disponibles informados equivalen conservadoramente a 60,536 GiB; presupuesto completo 56 GiB, margen adicional 4,536 GiB. Se resuelve el déficit aritmético anterior sin modificar el ZIP/SHA ni reducir protecciones. Cuotas/mounts, PostgreSQL compartido, validación nativa y DNS/HTTPS siguen pendientes antes de instalar.

Transferencia manual preparada en deployment/linux/production-6511/Transfer-Package.ps1: por defecto verifica solo SHA local; -Transfer crea staging nuevo privado, copia ZIP/SHA y comprueba integridad remota, sin instalar ni iniciar servicios. No se ejecutó SSH/SCP ni se modificó el servidor en esta etapa. ZIP final 6.5.10 e inventario vacío/globalfalse/inactive/disabled conservados.
## Etapa 6.5.12 — un único Ubuntu, directorios en ext4 existente

[Arquitectura](deployment/linux/production-6512/README.md), [instalación/verificación/rollback](deployment/linux/production-6512/INSTALLATION.md), [validación](deployment/linux/production-6512/VALIDACION.md). Nuevo perfil sin AssertPathIsMountPoint, volúmenes nuevos o dependencia de BPF: rutas/permisos/espacio, límites cgroupv2/I/O y tabla nftables exclusiva verificada. Guardia previa/periódica detiene solo el monitor por fallos críticos; copias cifradas en flujo acotado, journal propio con syslog del proxy. No son cuotas duras de directorio/base.

482 pruebas aprobadas (348 backend, 134 escritorio) con PostgreSQL temporal, DVR simulados y Edge. No se ejecutó nada en Ubuntu. Quedan validaciones nativas, nft/NF_TABLES, I/O sobre LVM, rutas/ACL, DNS/TLS, aislamiento SQL y recuperación. La instalación preparada deja inventario vacío, globalfalse y servicio/timer inactive/disabled. Sin migraciones nuevas, cambios de backend/frontend/secretos, infraestructura adicional o push.

Builder local: `node backend/scripts/build-linux-6512.cjs artifacts/la-plata-linux-6512-NUEVO`. Compresor compartido con compatibilidad del perfil anterior: `powershell.exe -NoProfile -File backend/scripts/Compress-Linux6510.ps1 -Bundle artifacts/la-plata-linux-6512-NUEVO -Zip artifacts/la-plata-linux-6512-NUEVO.zip`. Salidas nuevas, sin sobrescribir ZIP/staging6510. SHA final e informe publicados en artifacts/la-plata-linux-6512.REPORT.md.
## Etapa 6.5.13 — diagnóstico SSH directo realizado

[Informe técnico y evidencias](deployment/linux/production-6513/INFORME.md). Conexión directa como lpsupp lograda con identidad SSH fijada; solo lecturas, sin sesión root, instalación, migraciones, cambios de configuración/reglas o DVR. Ubuntu24.04.4/Node24.18.1/PG16.15,64,169GiB libres,902archivos íntegros, parsernativo de unidades aprobado. Soporte inactive/disabled y puertos80/443/3000/8443libres en la observación.

Pendientes: controlio efectivo sobreLVM, pruebasnft, stagingrootprotegido (home0775 no es válido para instalar con sudo), autenticaciónSQLexclusiva antePUBLICCONNECT, HTTPS/DNS/guardia/custodia/restauración. No se declara apto para producción ni se cambia installationApproved/monitoringEnabled. El ZIP6512 conserva el SHAaprobado. Tres pruebas locales nuevas de sanitización aprobadas; las482de6512 son evidencia anterior.
## Etapa 6.5.14 — capacidad y primera conectividad autorizada

[Informe](deployment/linux/production-6514/INFORME.md), [evidencia Fase A](deployment/linux/production-6514/connectivity-evidence-2026-11-03.json) y [red propuesta, sin aplicar](deployment/linux/production-6514/NETWORK-PROPOSAL.md). El usuario confirmó 172.168.165.8 para sucursal 65 y autorizó solo ruta/ICMP/TCP80/443. Ubuntu tiene ruta, pero no hubo respuesta ICMP y ambos TCP agotaron 2 s. No hubo HTTP, credenciales DVR ni ISAPI; Fase B pendiente. No se probaron otras sucursales.

El motor actual es exclusivamente DVR Hikvision, intervalo mínimo 60 s y despacho serial cada 10 s. No está listo para 325 equipos cada 10–30 s. Se preparó un modelo determinista offline, proyección de historia, propuesta multiprotocolo/cola y plan progresivo, sin modificar backend, frontend, migraciones o límites. Cuatro pruebas nuevas aprobadas; no son un benchmark nativo. No se instaló ni activó nada en Ubuntu ni se cambió el paquete aprobado 6.5.12.
## Etapa 6.5.15 — HTTP del DVR 65 accesible desde Ubuntu

[Informe y resultados](deployment/linux/production-6515/INFORME.md). Prueba autorizada al único destino172.168.165.8: tracepath alcanzó4saltos, TCP80conectó en7ms y GET/ sin autenticación devolvióHTTP200en13ms. TCP443rechazado; ICMPecho sin respuesta. No se deduce caída por falta de ping ni se confirma identidad/ISAPI por elHTML.

Sin solicitudesISAPI, credencialesDVR, activación de monitoreo, instalación o cambios de red/servicios/DB. JSON de evidencia y script diagnóstico guardados localmente; paquete6512 intacto. El mensaje original quedó truncado y se limitó elGETa/.
## Etapa 6.5.16 — inventario 01–65 y diagnósticos concurrentes

[Informe, alcance, pruebas y piloto seguro](deployment/linux/production-6516/INFORME.md). Registro administrativo idempotente de sucursales deshabilitadas; diagnósticos DVR con hasta dos trabajos y control entre instancias; simulación de 65 DVR. Sondas TCP para otros equipos preparadas como módulo pasivo, todavía sin programador/API propios. HTTP del DVR 65 accesible, HTTPS no disponible en la prueba: no se ejecut? ISAPI real ni se activó monitoreo. No hay migraciones ni dependencias nuevas; paquetes aprobados anteriores intactos.

Validación final 6.5.16: 503 pruebas aprobadas (367 backend y 136 escritorio), sin fallas ni omisiones; PostgreSQL temporal y DVR simulados, con Edge real. Suite local en Node.js 22; ejecución nativa de la versión nueva en Ubuntu/Node.js 24/PostgreSQL 16 pendiente de autorización.

## Etapa 6.5.17 — paquete nuevo y preparación del piloto

[Informe técnico y bloqueos](deployment/linux/production-6517/INFORME.md), [procedimiento condicionado](deployment/linux/production-6517/PILOTO.md). ZIP 6517 con aplicación 6516 y perfil 6512 intacto: 906 archivos más manifiesto, SHA publicado en artifacts/la-plata-linux-6517.zip.sha256. 508 pruebas aprobadas con PostgreSQL temporal y Edge; cinco módulos compilados sin ejecución en Ubuntu/Node24. Sin instalación, migraciones, ISAPI real o activación. El piloto sigue bloqueado por transporte seguro al DVR65, perfil manual acotado y validaciones nativas/host pendientes; no eludir guardias de commissioning.

## Etapa 6.5.18 — perfil de piloto manual independiente

[Informe y requisitos pendientes](deployment/linux/production-6518/INFORME.md) · [instalación/rollback condicionados](deployment/linux/production-6518/INSTALLATION.md). Entrega artifacts/la-plata-linux-6518-r3.zip: cuenta, rutas, DB/roles y unidad piloto separados, HTTPSloopback9443 y red acotada al DVR65. API/SQL bloquean activación automática; entrada piloto usa cuatro conexiones y reserva una para guardias. Transporte inicial blocked, sin ISAPI real hasta canal cifrado aprobado. Sin instalación, cambios de servidor o migraciones en Ubuntu.

Validación final6518: 520 pruebas aprobadas (384backend/136escritorio), sin fallas u omisiones; seis módulos compilados sin ejecución en Node24/Ubuntu. SQL05 es adicional y exclusivo de la base piloto: no se modificaron migraciones originales ni se aplicó en Ubuntu. HTTP protegido requiere aprobación e interfaz cifrada fijada por nftables; el piloto real continúa bloqueado sin esa evidencia.

## Etapa6.5.19 — preparación inicial realizada en Ubuntu

[Informe de cambios y bloqueos](deployment/linux/production-6519/INFORME.md) · [reversión conservadora](deployment/linux/production-6519/REVERSIÓN.md). ZIP6518-r3 transferido y verificado; cuenta laplata-monitor (nologin/bloqueada) y rutas piloto protegidas preparadas. Siete unidades validadas fuera de systemd; cuatro dependencias importadas como usuario técnico. Sin instalar unidades, daemon-reload, bases/roles/migraciones, backend, cambios de red o monitoreo. Adaptación de cuenta trazada en copia separada; hace falta adopción compatible y resolver TLS/DB/I/O antes del arranque. No reejecutar el preparador de ejecución única.

## Etapa 6.5.20 — piloto aprovisionado y detenido

[Informe y evidencias](deployment/linux/production-6520/INFORME.md) · [recuperación y reversión](deployment/linux/production-6520/RECUPERACION.md). Base y cinco roles exclusivos creados, diez migraciones aprobadas aplicadas solo al piloto, aislamiento SQL comprobado y secretos/TLS protegidos. I/O nativo acotado validado; siete unidades instaladas e inactivas, backend y timer deshabilitados. Respaldo cifrado con catálogo verificado; restauración completa pendiente. Seis regresiones del guardia aprobadas localmente y en Node 24/Ubuntu. Sin arranque del backend, monitoreo, ISAPI, aplicación de firewall ni cambios Nginx. Requisitos pendientes y caducidades detallados en el informe.

## Etapa 6.5.21 — piloto validado; comprobación posterior al reinicio completada

[Informe](deployment/linux/production-6521/INFORME.md) · [continuidad y reversión](deployment/linux/production-6521/REVERSIÓN.md) · [pruebas](deployment/linux/production-6521/TEST-RESULTS.json). Se validaron arranque HTTPS loopback9443, restauración independiente, recursos/guardia, inventario desde Edge y 30 pruebas nativas simuladas. Suite local final: 384 backend + 136 escritorio, más 15 comprobaciones adicionales. Tras encender Ubuntu se verificaron 907 archivos, diez migraciones, dos respaldos y el estado inactive/disabled del backend/timer, sin listener9443 ni monitoreo. Evidencias recuperadas y SHA cotejados. Tabla nft runtime ausente tras reinicio y kernel actualizado; revalidar red/límites antes del próximo arranque autorizado. Sin ISAPI real; transporte seguro al DVR65 y custodia externa pendientes. No reejecutar aprovisionamiento ni habilitar servicios automáticamente.

## Etapa 6.5.22 — arranque controlado validado con kernel actual

[Informe](deployment/linux/production-6522/INFORME.md) · [recuperación y reversión](deployment/linux/production-6522/RECUPERACION.md). Restaurado el respaldo más reciente en clúster independiente, I/O acotado y límites efectivos verificados. Red exclusiva persistente por su propia unidad systemd; backend y timer siguen disabled y quedaron detenidos tras probar HTTPS/SQL/Edge. Suite local 384 backend + 136 escritorio + 9 regresiones; 30 pruebas nativas simuladas, 8 API/TLS, 6 Edge públicas y 7 administrativas aprobadas. Sin ISAPI real ni monitoreo automático. Custodia externa, canal cifrado al DVR y acceso definitivo del cliente pendientes; no reejecutar scripts de una ejecución única.

## Etapa 6.5.23 — backend activo y habilitado con monitoreo apagado

[Informe](deployment/linux/production-6523/INFORME.md) · [mantenimiento](deployment/linux/production-6523/MANTENIMIENTO.md) · [transporte DVR65](deployment/linux/production-6523/TRANSPORTE-DVR65.md). Servicio active/enabled, reinicio y recuperación automática en 38,269 s comprobados; continuidad tras cerrar SSH, HTTPS/SQL y límites verificados. Custodia cifrada entregada y verificada en Documentos del usuario, vinculada a DPAPI y con nota de firma del verificador. Monitoreo e ISAPI real siguen bloqueados. Aprobación vence 06/11/2026 09:37 Paraguay: renovar administrativamente antes de esa fecha. Acceso directo del cliente pendiente de DNS/certificado/confianza; prueba actual por túnel SSH. Suite local 384 backend + 136 escritorio + 9 regresiones, 30 nativas simuladas, 8 API/TLS y 6 Edge públicas aprobadas. Sin migraciones, cambios de servicios ajenos o push.

## Etapa 6.5.24 — backend con autorizacion persistente y revocable

[Informe](deployment/linux/production-6524/INFORME.md) · [operacion y reversion](deployment/linux/production-6524/OPERACION.md). Backend Ubuntu activo/habilitado, con politica v2 sin vencimiento administrativo de 48 h; reemplaza el plazo informado en 6.5.23. Guardia, TLS, nftables, integridad, recursos y parada segura conservados. Revocacion, bloqueo de arranque, reinicio y recuperacion real en 39,293 s comprobados. Respaldo cifrado diario propio habilitado, copias anteriores intactas. Pruebas: 392 backend + 136 escritorio + 105 nativas aisladas + 8 API/TLS + 6 Edge, sin fallas. Monitoreo automatico y transporte al DVR65 siguen bloqueados; no se habilitaron equipos. Certificado vence 04/12/2026; acceso directo DNS/HTTPS, transporte seguro y perfil progresivo de produccion pendientes. Sin migraciones ni cambios en servicios ajenos.

## Etapa 6.5.25 — HTTPS directo por IP desde Windows

[Informe](deployment/linux/production-6525/INFORME.md) · [renovación y reversión](deployment/linux/production-6525/RENOVACION-REVERSION.md). La ventana Tauri real conectó a https://10.0.111.140:9443 con TLS1.3 y CA interna confiada en CurrentUser, sin túnel, DNS, excepción de certificado o inicio de sesión interactivo. Acceso limitado a 192.168.12.41; panel de solo lectura separado de autorización administrativa. Backend active/enabled, guardia vigente, recuperación en 37,261s y monitoreo real deshabilitado. Pruebas: 397 backend + 137 escritorio + 7 Tauri reales + 8 TLS/seguridad Windows + 7 API Ubuntu, sin fallas finales. Certificado hasta 02/02/2027; renovar antes 03/01/2027. Comprobación de continuidad realizada el 05/11/2026. Sin migraciones ni cambios a servicios ajenos.

La Etapa 6.5.30 incorpora autorización de destinos desde Windows, credenciales reutilizables y alta periódica controlada de DVR. Procedimiento, evidencia y ejecutable: [deployment/linux/production-6530/INFORME.md](deployment/linux/production-6530/INFORME.md).

La Etapa 6.5.31 incorpora grabaciones automáticas por canal, perfiles horarios ISAPI validados por DVR y alertas bajo políticas explícitas. Resultados reales de las sucursales 08 y 65, artefactos y reversión: [deployment/linux/production-6531/INFORME.md](deployment/linux/production-6531/INFORME.md).
