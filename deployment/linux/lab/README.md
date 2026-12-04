# Ensayo nativo 6.5.6 — solo VM Ubuntu independiente

Este paquete NO se instala como servicio. Conserva intacto el bundle 6.5.5 auditado y agrega un sidecar de ensayo, pruebas y bloqueo de red. No ejecutarlo en 10.0.111.140, ni en una copia conectada a redes/secretos operativos. No usa SSH, sudo, systemctl start/stop/enable, usuarios nuevos, migraciones de producción ni configuración global de Nginx.

## Estado honesto de compatibilidad

La auditoría y los tests locales se realizan en Windows/Node22/PG18. La ejecución Ubuntu24/Node24/PG16 NO se puede afirmar hasta obtener el JSON final del ensayo. WSL devolvió código 50 y no se encontró Docker Desktop en el puesto. El sidecar permite obtener esa evidencia de forma reproducible, pero no la sustituye.

Se corrigieron únicamente rutas/herramientas de la prueba Linux de PostgreSQL: usa binarios sin .exe, OpenSSL de Linux y fileURLToPath (también admite rutas con espacios). No se cambia backend/src, frontend ni migraciones 001–010. La función de servicio existente maneja SIGTERM y usa rutas de node:path; no requiere WinSW en Ubuntu. Las dependencias de producción del ZIP son JS, sin .node/.so/.dll/.exe; los shims npm de Windows no se invocan para iniciar Node directamente.

## Prerrequisitos aprobados por IT

- VM NUEVA Ubuntu 24.04 x86_64, independiente del candidato; usuario ordinario sin root.
- Node 24 en /usr/bin/node (el ejecutable usado debe resolver a ese mismo binario). Comparar patch con 24.18.1 del candidato; se registra la versión efectiva.
- Binarios PostgreSQL16 en /usr/lib/postgresql/16/bin, incluyendo initdb/pg_ctl/postgres/pg_dump/pg_restore. Comparar patch con 16.15.
- /usr/bin/openssl, /usr/bin/systemd-analyze y /usr/sbin/nginx ya aprovisionados en esa VM. No se instala ningún paquete automáticamente.
- Al menos 1,5 GiB RAM y 2 GiB libres en /tmp; preferible 2 vCPU/4 GiB para representar el candidato. Usar disco local, sin datos reales.
- La VM puede aislarse de las redes DVR mediante controles existentes de la plataforma, previamente autorizados. El lanzador no cambia firewall o red.

Si falta un componente, detenerse y solicitar su provisión al responsable del laboratorio. No resolverlo instalando herramientas en el servidor compartido. No aprovisionar systemd units ni cuentas laplata-monitor: este ensayo valida procesos no privilegiados y sintaxis, no instala servicios.

## Transferencia y plan sin cambios

Copiar SOLO la-plata-linux-656-lab.zip y su SHA-256 aprobado al laboratorio. No copiar el repositorio entero, .env, AES, claves ni certificados existentes. Las pruebas reciben certificados/credenciales nuevos generados en la ejecución. La CA ficticia no se instala en ningún almacén global.

En PowerShell del puesto de preparación:

```powershell
npm run test:linux
npm run build:linux-lab
# El build exige salida nueva y verifica tanto el ZIP 655 original como su manifiesto fijo.
node artifacts/la-plata-linux-656-lab/native/run.cjs plan
```

En una consola de la VM independiente, SIN sudo, comandos uno por uno:

```bash
node --version
/usr/bin/node --version
/usr/lib/postgresql/16/bin/postgres --version
/usr/bin/openssl version
/usr/sbin/nginx -v
/usr/bin/systemd-analyze --version
# Pegar el SHA-256 del paquete aprobado por otro canal, no calcular y aprobar el mismo archivo a ciegas.
read -r -p 'SHA-256 aprobado del paquete: ' EXPECTED_SHA
[[ "$EXPECTED_SHA" =~ ^[A-Fa-f0-9]{64}$ ]] || { echo 'Hash inválido'; exit 1; }
printf '%s  %s\n' "$EXPECTED_SHA" la-plata-linux-656-lab.zip | sha256sum --check --status || exit 1
mkdir -m 700 "$HOME/la-plata-lab656" || exit 1
unzip -q la-plata-linux-656-lab.zip -d "$HOME/la-plata-lab656"
node "$HOME/la-plata-lab656/native/run.cjs" plan
```

El directorio de extracción debe ser nuevo: si mkdir falla, no continuar ni sobrescribir. No habilitar SSH/WinRM ni copiar archivos al candidato. El plan verifica todos los hashes, el origen 655 y ausencia de enlaces/rutas de escape; no crea clúster ni inicia procesos.

## Ejecución explícita autorizada

Después de verificar que esta es la VM independiente y de aprobar los prerrequisitos:

```bash
set -o pipefail
node "$HOME/la-plata-lab656/native/run.cjs" run --confirm=INDEPENDENT_UBUNTU_LAB | tee "$HOME/la-plata-lab656-result.json"
```

No escribir contraseñas ni ejecutar sudo. El lanzador rechaza root, otro SO/Node mayor distinto, la IP del candidato entre interfaces, el servicio de Soporte IT o una instalación persistente existente. Estos controles NO sustituyen la identificación de la VM por el operador: NAT/aliases u otra ubicación del servicio podrían ocultar su identidad. No existe opción para omitirlos.

Todo dato mutable se crea en /tmp/laplata-replacement-514-XXXXXX con modo 0700 y marcador propio. Ese prefijo se conserva para reutilizar los validadores de las pruebas existentes; el marcador indica etapa 6.5.6. El PostgreSQL temporal escucha solo 127.0.0.1 en un puerto aleatorio >=49152, socket dentro del directorio propio, SCRAM y contraseña ficticia; no usa 5432. Antes de CREATE DATABASE se cotejan PID, propietario, binario, directorio y puerto del postmaster, y luego data_directory mediante SQL. Cada conexión/CLI usa parámetros o entorno nuevos; no hereda PGHOST/PGSERVICE/PGPASSWORD/DATABASE_URL del operador.

No hay dispositivos en el inventario público del backend real del ensayo; el global permanece deshabilitado. Los DVR ficticios existen en esquemas efímeros usados por factories con transporte en memoria. La guardia de red aplicada a los procesos Node bloquea destinos externos, DNS arbitrario, puertos 22/80/443/3000/5432 y listeners wildcard. Solo admite loopback en puertos altos y el socket del clúster propio. Esta guardia no se incorpora al backend productivo; los comandos pg_ctl/libpq tienen además rutas y conexiones explícitas al clúster nuevo.

Se ejecutan secuencialmente pruebas existentes de persistencia, servicio HTTPS e inventario/backup. El límite de cada fase evita cargas sin fin. PostgreSQL utiliza shared_buffers32MiB, work_mem4MiB, max_connections40; no se reproduce una flota de 65 DVR reales.

## Qué evidencia debe producir

- Versiones reales de Node/PostgreSQL y arquitectura, hashes 655 verificados y clúster propio confirmado.
- Permisos SQL runtime/backup; diagnósticos ISAPI simulados de 16 canales, dos fallas/dos recuperaciones, historial y no duplicación.
- pg_dump → CMS → pg_restore en otra base NUEVA del clúster temporal; conteos de historial, ciphertext y descifrado con AES ficticia correspondiente.
- HTTPS del entry original, token/CA/SAN incorrectos rechazados y 40 consultas de salud a concurrencia4 con p95 medido.
- SIGTERM real con salida0, SIGKILL exclusivamente del child creado y nuevo arranque saludable. Esto NO prueba Restart=on-failure bajo systemd.
- nginx -t con configuración renderizada en el prefijo privado, puertos de prueba y certificados nuevos. Se fijan también error_log con -e y temporales HTTP en el prefijo privado. No arranca Nginx ni abre sus listeners.
- systemd-analyze verify de la unidad propuesta, sin instalarla. Un warning/error por recursos futuros se conserva como gate pendiente, no se presenta como éxito.
- Inventario público vacío, monitoreo global deshabilitado, procesos propios detenidos y limpieza confirmada.

Un JSON final nativo satisfactorio contiene nativeExecuted=true, nativeIntegrationSuitePassed=true, httpsStarted=true, sigtermGraceful=true, processRecoveryPassed=true y cleanupConfirmed=true. systemdRuntimeExecuted=false, nginxStarted=false y candidateContacted=false deben permanecer así. Si alguna fase falla, NO declarar Linux validado aunque fases anteriores hayan pasado.

## Limpieza y fallos

Si pasa, se detienen el child y PostgreSQL propios y se elimina exclusivamente el directorio temporal marcado; el JSON final queda en HOME. El bundle transferido no se borra automáticamente.

Ante fallo, se intenta detener solo los procesos creados y se conserva la carpeta privada, logs y partial-report.json. No compartir esa carpeta completa: contiene secretos ficticios y material TLS temporal. Compartir primero el informe saneado, no backend.env ni claves.

Para una carpeta retenida cuyos procesos ya se detuvieron, copiar la RUTA EXACTA informada (no comodines):

```bash
node "$HOME/la-plata-lab656/native/run.cjs" cleanup /tmp/laplata-replacement-514-XXXXXX --confirm=CLEAN_OWN_LAB
```

El helper exige marcador/propietario/ruta correctos, ausencia de postmaster.pid y backend.pid y árbol sin enlaces. No hace pkill, killall, DROP DATABASE en servidores externos ni rm -rf genérico. Si quedaron procesos después de interrumpir la consola, NO forzar limpieza ni quitar marcadores: revisar PID y argumentos del propio laboratorio y pedir soporte antes de detenerlos. No borrar /tmp completo ni directorios de PostgreSQL instalados por IT.

Tras archivar el JSON y aprobar la limpieza, retirar el bundle transferido según política de IT. Ningún paso desinstala paquetes o modifica configuraciones globales.

## Riesgos que el ensayo no cierra

La unidad systemd NO se instala: faltan ACL reales de la cuenta dedicada, sandbox/cgroups, namespace de journal, recuperación del manager, inicio tras reboot y funcionamiento sin sesión SSH. Tampoco se valida DNS/certificado corporativo, Nginx como proxy activo ni red a DVR. La carga corta de salud no mide la retención a largo plazo ni el peor caso de 65 timeouts/15min. En el candidato compartido, 2 vCPU/3,8GiB y disco único requieren medir competencia con Soporte IT/PostgreSQL y establecer límites/retención/backups externos. No se habilita monitoreo ni se ensaya corte de la sucursal22.
