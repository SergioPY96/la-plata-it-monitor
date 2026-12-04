# Etapa 6.5.6 — compatibilidad Linux y ensayo previo

## Dictamen

El paquete 6.5.5 supera la auditoría de integridad y exclusiones. El backend es **candidato compatible** con Ubuntu24/Node24 por las APIs y dependencias utilizadas, pero **la ejecución nativa no ha sido comprobada en esta etapa**. No se dispone de Ubuntu operativo en el puesto: WSL respondió código50 y Docker Desktop no se encontró. No se conectó al servidor candidato. No es una aprobación de despliegue ni de capacidad.

Se preparó un ensayo reproducible en VM independiente, no privilegiado y sin instalar servicios. Puede ejecutarse allí de forma controlada después de verificar la VM y aprovisionar prerrequisitos aprobados. No corresponde ejecutarlo en 10.0.111.140.

## Auditoría del artefacto original

| Comprobación | Evidencia | Resultado |
|---|---|---|
| SHA-256 del ZIP 655 | 0131DD12B87710F125373EFFADE12858566874C3A7E4CFF5B1DD54053FEDEE64 | Coincide con el publicado |
| SHA-256 del manifest.json | D2C3E19A85580C1D195B83C699464856DF4727BC0318CCF7DAC55CBC75A072D8 | Fijado en el sidecar |
| Archivos con hash | 883 | Todos verificados tras extraer |
| Entradas ZIP, incluidos directorios | 889 | Sin rutas de escape ni enlaces simbólicos |
| Archivos del release backend | 865 | Sin frontend/Tauri/pruebas/fixtures/.env |
| Material PEM/KEY/PFX/P12 y binarios nativos del release | 0 | Sin secretos/certificados existentes ni addons .node/.so/.dll/.exe |
| Dependencias | JS y módulos nativos incorporados en Node; lock y node_modules fijados | Sin compilación npm en el candidato |

Los scripts shim npm de Windows no se utilizan para ejecutar el servidor. Las plantillas de configuración fuera del release contienen marcadores, no credenciales reales. Se mantiene el ZIP 655 original sin reempaquetarlo ni sobrescribirlo. El manifiesto y el hash no sustituyen la aprobación de procedencia por un canal independiente.

## Compatibilidad revisada y ajustes justificados

- ESM, Express5, pg, fast-xml-parser y crypto/https de Node usan APIs disponibles en Node24. El arranque existente maneja SIGTERM/SIGINT; SIGBREAK se registra solo en Windows. Las rutas del backend usan node:path y file URLs. No se modificó backend/src ni su lógica de monitoreo/ISAPI.
- La prueba de despliegue Linux tenía rutas C:/Program Files, sufijos .exe y conversión manual de URL a archivo. Se corrigió solo esa infraestructura: selección por plataforma y fileURLToPath. Las pruebas vuelven a pasar en Windows; falta ejecutarlas con binarios16 en Ubuntu.
- Se agregó un sidecar nativo y un empaquetador de laboratorio que copia el bundle 655 verificado, pruebas seleccionadas y herramientas de ensayo. No copia los PEM de desarrollo: los certificados, AES y credenciales ficticias se generan en cada ejecución.
- Se excluye la carpeta lab del siguiente empaquetado productivo. El paquete original permanece inmutable. El runner Windows incorpora las nuevas comprobaciones de integridad y pruebas sin convertir su ejecución en un ensayo Linux.
- La unidad y el vhost originales no se instalan ni modifican: el sidecar revisa la unidad con systemd-analyze verify (generadores y man deshabilitados) y prepara nginx -t con prefijo, logs, PID, temporales y certificados exclusivamente dentro de su directorio propio.

## Resultados realmente obtenidos

**455 pruebas aprobadas: 321 backend y 134 escritorio, sin fallos, cancelaciones ni omisiones**, en Windows, Node22.17.1 y PostgreSQL18 temporal, con Edge. Incluyen los casos anteriores de PostgreSQL independiente, TLS, permisos SQL, DVR simulados, incidencias, historial y backup CMS/restore.

Las ocho comprobaciones nuevas cubren el sidecar fijado al origen, plan sin ejecución, rechazo de manipulación, entorno sin PG/secretos heredados, limpieza fuera de alcance rechazada, rechazo del candidato/servicios existentes y una prueba real del preload: eco loopback permitido y sockets externos/5432/DNS arbitrario rechazados antes de conectar. Ninguna de ellas acredita ejecución en Ubuntu.

## Ensayo nativo preparado

El procedimiento completo y comandos de ejecución/limpieza están en el README del sidecar (deployment/linux/lab/README.md en las fuentes, native/README.md en el ZIP de laboratorio).

Requiere VM nueva Ubuntu24.04 x86_64, Node24 del sistema, PostgreSQL16, OpenSSL, systemd-analyze y Nginx ya aprovisionados; usuario sin root. La herramienta no instala paquetes ni servicios. Valida plataforma, usuario, recursos y ausencia de señales del candidato; la identidad de la VM debe confirmarse también por el operador.

El clúster se inicializa desde cero bajo un directorio /tmp propio0700 con marcador, UID, puerto alto, socket privado y SCRAM. Se coteja identidad del postmaster antes de conectarse y data_directory antes de crear una base de pruebas. Nunca se utiliza 5432, un servicio PostgreSQL existente ni perfiles del entorno. Los procesos Node solo pueden conectar/listen en loopback y puertos altos, con bloqueo explícito de puertos operativos y de destinos DVR. El guard es del laboratorio y no se incorpora al backend productivo.

El ensayo ejecutará pruebas SQL/ISAPI en memoria, backup/restauración en otra base nueva del clúster propio, entry HTTPS original, negativos TLS/token/SAN, carga corta de salud, cierre SIGTERM y recuperación del child tras SIGKILL. Nginx se comprueba en modo -t sin arrancar; systemd solo verifica sintaxis. No se crean usuarios, units, virtual hosts globales ni reglas de red.

Si termina correctamente, se detienen solo los procesos propios y se elimina únicamente su árbol marcado. Ante fallos se preservan logs privados y un informe parcial y se rechaza una limpieza insegura. No existe killall/pkill ni eliminación genérica de /tmp. Nunca publicar los archivos de secretos aunque sean ficticios.

## Riesgos y gates pendientes

| Área | Pendiente antes de producción |
|---|---|
| Ubuntu24 / Node24 / PG16 | Ejecutar el sidecar y conservar JSON/TAP/versiones; comparar patches con el candidato |
| systemd real | Cuenta dedicada, permisos efectivos, sandbox/cgroups, journal namespace, recuperación y arranque sin sesión/reboot; no se instalan en este ensayo |
| HTTPS/Nginx | CA/SAN/token en el proceso; luego DNS/certificado corporativo y proxy activo en otro gate autorizado |
| CPU | La auditoría previa mostró 2 vCPU compartidas; medir convivencia con Soporte IT y peor caso de timeouts, sin elevar concurrencia ISAPI |
| RAM | Auditoría previa: 3,8GiB; revisar límites512/768MiB del monitor y carga de PostgreSQL/Soporte IT; no son reservas garantizadas |
| Disco | Auditoría previa: 27,6GiB libres en filesystem compartido; medir crecimiento de checks/notificaciones/backups y restauración, sin purgar historial automáticamente |
| Red | Ningún DVR consultado; el guard de Node no reemplaza el aislamiento de red de la VM ni protege cualquier ejecutable arbitrario |
| Backups | Flujo compartido probado localmente; falta ejecución16/OpenSSL nativa, custodia AES, catálogo confiable y restauración externa |
| Corte | Mantener intacto el monitor actual; pausa/drenaje/backup/corte coordinados y aprobación antes de activar; locks no cubren dos bases copiadas activas |

Las cifras del candidato provienen de la auditoría anterior; no se volvieron a medir ni garantizan disponibilidad actual. Una carga corta de 40 health a concurrencia4 no certifica el monitoreo de 65 DVR durante meses.

## Archivos y alcance

Nuevos: backend/scripts/build-linux-lab.cjs; deployment/linux/lab/{run.cjs,guard.cjs,README.md}; backend/test/linux-native-lab.test.js y este informe. Modificados: prueba Linux de integración, prueba de exclusiones del paquete, runner de pruebas, build-linux.cjs, package.json y enlaces/documentación. No hay dependencias npm ni migraciones nuevas, cambios de frontend/backend funcional ni secretos copiados.

Fuente para verificaciones sin servicios: [systemd-analyze255](https://www.freedesktop.org/software/systemd/man/255/systemd-analyze.html) y [opciones Nginx](https://nginx.org/en/docs/switches.html). Su aprobación sintáctica no equivale a validar el servicio en ejecución.
