# La Plata IT Monitor - cliente Windows (etapas 2, 3, 3.1, 4 y 5)

Cliente interno para Windows 10/11 con Tauri 2 y el HTML/CSS/JavaScript compartido
de `../frontend`. La interfaz conserva la bienvenida y permite guardar la URL
publica de configuracion del backend. La etapa 3 consulta las sucursales reales por
HTTPS y muestra el estado de conexion. No genera ni distribuye un instalador.

La configuracion actual de CORS/HTTPS, el contrato API y la verificacion completa
estan en [la integracion de etapa 3](../README.md#integracion-actual---etapa-3).

## Diagnóstico manual — etapa 5

El detalle de DVR incluye Verificar ahora, progreso, resultados fechados e historial.
Exige autorización administrativa; no se ingresan credenciales de DVR en el cliente.
El backend ejecuta todas las consultas ISAPI, únicamente tras confirmación.
La UI no se conecta a las IP de los dispositivos ni activa tareas periódicas.
Ver el README raíz para configurar destinos/credenciales en el servidor y realizar
posteriormente la primera comprobación real. No fue ejecutada en esta entrega.

## Inventario — etapa 4

La pestaña Dispositivos permite consultar, registrar y editar equipos y canales.
Los pilotos 35 y 65 se registran explícitamente; no se contactan equipos.
La edición exige autorización administrativa en memoria y está cerrada por defecto.
No se empaquetan claves ni conexiones PostgreSQL en el cliente.
Ver [instalación, autorización, API y pruebas](../README.md#inventario-de-dispositivos-y-canales--etapa-4).

## Correccion nativa de etapa 3.1

Se identifico un ejecutable anterior a main.rs, sin la bandera nativa. Recompilar
restablecio la señal real en WebView2. El script se comparte con las pruebas mediante
include_str!; no se habilita desarrollo con datos editables. Una señal ausente se
reporta como inicializacion nativa, separada de validacion, almacenamiento y red.

Cerrar la ventana vieja y ejecutar npm run desktop:dev desde la raiz. Para una
regresion sin simulacion, con el backend local iniciado:

```powershell
npm --prefix desktop run test:native
```

Resultado verificado: 16 pruebas backend y 33 desktop aprobadas, mas la regresion
nativa real aprobada; la prueba opcional PostgreSQL quedo omitida.

El comando compila con Cargo offline/locked, abre la ventana nativa con perfil
temporal, comprueba la propiedad inmutable, HTTP, health/branches y recarga. Usa
playwright-core solo para pruebas y no agrega permisos nativos ni plugins. Ver
[causa y pruebas](../README.md#correccion-de-inicializacion-nativa---etapa-31).

## Desarrollo HTTP local - etapa 3.1

Con npm run desktop:dev, guardar http://127.0.0.1:3000. El modo de desarrollo se
inyecta desde Rust, sin banderas editables ni secretos del cliente. Se comprueba
health antes de branches y se conserva la URL al reabrir. En produccion se exige
HTTPS, incluso si quedo guardada una direccion HTTP de desarrollo.

La CSP devCsp permite solo HTTP de 127.0.0.1:3000 y localhost:3000; csp de produccion
conserva exclusivamente HTTPS. No se admite HTTP remoto ni aliases numericos de
loopback. CORS usa la misma lista exacta para ambas rutas.

Ver [instrucciones, seguridad y pruebas de etapa 3.1](../README.md#desarrollo-local-http---etapa-31).
44 pruebas aprobadas (17 backend y 27 desktop). La conexion completa se probo en
Edge con HTTP y PostgreSQL real; la senal nativa de modo se emulo solo en pruebas.
La comprobacion de Rust/WebView Tauri se completa en la correccion nativa posterior.

## Arquitectura y alcance

- Servidor central: Node.js + Express + PostgreSQL de la etapa 1, conservado.
- El futuro motor de monitoreo funcionara permanentemente en el servidor.
- El cliente Tauri presenta la interfaz; abrirlo o cerrarlo no inicia ni detiene
  servicios. No incluye Node como sidecar, PostgreSQL ni credenciales de equipos.
- La comunicacion actual consulta GET /api/branches por HTTPS y conserva /api/health.
  La autenticacion de usuarios sigue pendiente dentro de la arquitectura acordada.
- No hay dashboard, ISAPI, monitoreo, conexiones a dispositivos, actualizaciones
  automaticas, despliegue, Microsoft Store ni publicacion en GitHub.

## Dependencias para desarrollar y compilar

1. Windows 10/11 (la configuracion se prepara para Windows x64).
2. Node.js 22+ y npm.
3. Rust estable mediante rustup con toolchain `stable-msvc` y Cargo disponibles
   en PATH. Tras instalar, reiniciar la terminal y comprobar `cargo --version`
   y `rustc --version`. Si corresponde, seleccionar `rustup default stable-msvc`.
4. Microsoft Visual Studio Build Tools: carga de trabajo **Desarrollo para el
   escritorio con C++**, incluidas las herramientas MSVC y Windows SDK.
5. Microsoft Edge WebView2 Runtime. En este equipo se detecto 155.0.4283.62.
6. Acceso a npm y crates.io para la primera instalacion/compilacion.

No hace falta tener PostgreSQL ni el backend corriendo para abrir la bienvenida.
`@tauri-apps/cli` es una dependencia de desarrollo local de desktop; no requiere
instalacion global. `tauri` y `tauri-build` son las dependencias Rust.
No se agrega un framework frontend ni plugins Tauri. jsdom es solo una dependencia de pruebas.

Referencias oficiales: [prerrequisitos](https://v2.tauri.app/start/prerequisites/),
[configuracion](https://v2.tauri.app/reference/config/) e
[instaladores Windows](https://v2.tauri.app/distribute/windows-installer/).

## Ejecutar en desarrollo

Desde la raiz de `la-plata-it-monitor`:

```powershell
npm --prefix desktop ci
npm run desktop:dev
```

Equivalente desde `desktop/`:

```powershell
npm ci
npm run dev
```

Si el proyecto esta en una carpeta UNC, abrir CMD y usar `pushd` con la ruta del
proyecto para asignar temporalmente una letra de unidad antes de ejecutar npm.
Al terminar, `popd` libera esa asignacion. Para compilar Rust se recomienda una
copia local de la carpeta del proyecto para evitar lentitud y limitaciones de la red.

La primera compilacion descarga los crates Rust y puede demorar. Tauri abre una
ventana nativa de 960x720 titulada **La Plata IT Monitor**. Se usa la barra de titulo
estandar de Windows. El binario release oculta la consola.

`frontendDist` apunta a `../../frontend`, relativo a `src-tauri/tauri.conf.json`:
no se duplica la interfaz y solo se incrusta esa carpeta. No se empaquetan el
backend, `.env`, las migraciones ni `node_modules`. Se usa el servidor de recursos
de desarrollo integrado de Tauri, sin Vite, Express ni un servidor API auxiliar.
No se configura `devUrl` al backend. Con la politica de red restrictiva de esta
etapa no se depende de recarga en caliente; reiniciar `dev` para verificar cambios.

## Configuracion de la URL del backend

En la bienvenida, abrir **Configurar direccion del servidor**. La URL comienza
vacia y se guarda en `localStorage` del WebView, por usuario y perfil de aplicacion,
con la clave `la-plata-it-monitor.backend-url.v1`. Se puede modificar o borrar sin
recompilar. No hay IP, host interno ni servidor predeterminado dentro del ejecutable.

Produccion y conexiones remotas admiten solo HTTPS y una ruta base opcional.
En desarrollo se permite HTTP local segun la politica de etapa 3.1. Rechaza usuario/contrasena, parametros
de consulta y fragmentos. Ingresar una direccion base sin secretos, tambien en la
ruta. La URL es configuracion publica: nunca guardar tokens, contrasenas ni claves
en localStorage. El frontend no importa el `.env` del servidor.

Guardar conecta y consulta las sucursales. Tambien se consulta una vez al abrir la
aplicacion si hay URL guardada y al pulsar Actualizar; no hay consultas periodicas.
Sin URL se muestra el estado pendiente de configurar. La tabla distingue carga,
error y lista vacia. La URL no equivale a una autenticacion de usuario.
No se carga contenido remoto: la interfaz siempre proviene del frontend local.

La CSP de produccion usa `connect-src https:`; devCsp agrega las dos URL HTTP locales de etapa 3.1. No se conceden permisos nativos ni
se incluyen plugins HTTP, filesystem, shell, autostart o updater. El backend restringe CORS a origenes exactos configurados por entorno.
La autenticacion de usuarios de la API permanece pendiente. Las credenciales de los
dispositivos deben permanecer exclusivamente en el servidor.

## Pruebas y diagnostico

Desde la raiz del proyecto:

```powershell
npm test
npm run desktop:test
npm --prefix desktop run info
```

- `npm test`: conserva las pruebas anteriores y agrega API, CORS y TLS; la prueba
  PostgreSQL real se activa con TEST_POSTGRES=1.
- `desktop:test`: conserva las 3 pruebas sobre URL HTTPS, rechazo de credenciales/protocolos
  inseguros, persistencia, borrado y conservacion de datos ante una URL invalida.
  Agrega pruebas del cliente API y de la interfaz: carga, errores, lista vacia,
  timeout, reintento, cancelacion de respuestas anteriores y renderizado seguro.
- `info`: diagnostica las dependencias nativas instaladas.

Validacion historica de etapa 2 (resultados actuales de etapa 3 en el README principal):

- 5 pruebas automatizadas aprobadas (2 backend + 3 desktop).
- Configuracion JSON validada contra el esquema de Tauri CLI 2.12.4.
- Interfaz probada con Edge en modo headless bajo la misma CSP: bienvenida,
  configuracion HTTPS, rechazo de credenciales, guardado, persistencia, borrado y
  ancho de 480px; sin errores JavaScript ni solicitudes externas de la pagina.
  Esta prueba de navegador no sustituye la ejecucion del WebView de Tauri.
- Sintaxis JavaScript revisada y hashes de los 19 archivos existentes de
  `backend/` y `database/` comparados con la captura anterior a esta etapa.
- `npm run desktop:dev` intentado: se detuvo en `cargo metadata` porque Cargo no
  esta instalado. `tauri info` confirmo ausencia de Rust, MSVC y Windows SDK.
  **No se logro compilar ni abrir una ventana Tauri.**
- No se ejecuto la compilacion release ni se genero instalador `.exe`.

Las herramientas temporales usadas para probar en Edge y validar el esquema no
son dependencias del proyecto. No se instalaron toolchains ni componentes de Windows.

## Validacion de etapa 3

14 pruebas backend y 16 desktop aprobadas; API comparada con PostgreSQL real.
Interfaz verificada en Edge con HTTPS y CORS reales. Migraciones sin cambios.
La compilacion y la ventana nativa Tauri siguen pendientes por los prerrequisitos
faltantes indicados en el diagnostico de etapa 2.

## Preparacion para un instalador privado posterior

Comando preparado, desde la raiz, para ejecutar cuando se indique generar el instalador:

```powershell
npm run desktop:build
```

Equivale a `tauri build --bundles nsis` desde `desktop/`. La salida prevista es:

```text
desktop/src-tauri/target/release/bundle/nsis/*-setup.exe
```

La configuracion NSIS instala para el usuario actual, usa idioma espanol y no
genera artefactos de actualizacion. Si falta WebView2, el instalador intentara
obtener el bootstrapper de Microsoft; esto requiere conectividad. Para una futura
distribucion sin Internet habra que elegir el modo offline de WebView2.

Pendientes antes de generar/distribuir:

1. Instalar Rust/Cargo, MSVC y Windows SDK, y reiniciar la terminal.
2. Ejecutar `desktop:dev` y verificar visualmente el WebView nativo en Windows.
3. Resolver la primera compilacion de Rust y conservar/versionar el Cargo.lock
   generado para fijar las versiones nativas. Aun no pudo generarse en este entorno.
4. Cuando se solicite, compilar release/NSIS y probar instalacion, apertura y
   desinstalacion en Windows 10/11.
5. Definir version de entrega, firma de codigo si La Plata la requiere y mecanismo
   de distribucion privada. No hay certificados ni claves de firma en el proyecto.

El identificador local de la aplicacion es `com.laplata.itmonitor`. Cambiarlo
posteriormente puede cambiar la ubicacion del perfil/configuracion del WebView.
