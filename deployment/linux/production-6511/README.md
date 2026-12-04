# Etapa 6.5.11 — almacenamiento y preparación de transferencia

## Dictamen

**El ZIP 6.5.10 permanece íntegro y adecuado para transferir y revisar. El bloqueo aritmético anterior de espacio queda resuelto con la capacidad informada. No se autoriza todavía instalar, migrar, iniciar el servicio o activar monitoreo.**

El usuario confirma raíz de 77 GB, unos 65 GB disponibles y 12% de uso tras ampliar LVM; Ubuntu24, Node24.18.1, PG16.15 y Nginx, con Soporte y sus sitios detenidos/deshabilitados y datos/respaldos conservados. Son datos aportados, no una medición SSH de esta etapa. No se modifica LVM ni se vuelve a auditar Soporte aquí. Antes de una instalación se reconfirmará espacio en bytes, filesystem de cada ruta e inodos: `df -B1 /`, `df -i /`, `findmnt -T /opt`, `findmnt -T /var/lib/postgresql`, `findmnt -T /var/backups`.

## Presupuesto completo

Se interpretan conservadoramente 65 GB como 65.000.000.000 bytes = **60,536 GiB**. Si la salida original era 65 GiB, hay margen adicional; no se asume. GiB = 1.073.741.824 bytes.

| Concepto | GiB | Alcance / condición |
|---|---:|---|
| Aplicación y runtimes | 2 | Dos releases, Node24 dedicado y herramientas; backend/dependencias del ZIP ocupan 4.574.275 bytes, no 2 GiB reales |
| Tablas, índices y TOAST | 8 | Objetos nuevos de laplata_monitor_prod, sin contar WAL |
| Journal y proxy | 1 | Journal propio 200 MiB/14d y logs Nginx separados con rotación |
| Backups locales cifrados | 20 | Copias/verificaciones/artefacto parcial dentro del presupuesto; copia externa obligatoria |
| Margen WAL del clúster compartido | 8 | Previsión adicional, no cuota por base ni autorización para modificar PG |
| Temporales / mantenimiento | 4 | Ordenaciones, migraciones y operaciones con margen; no duplicar WAL ni considerar que cubre cualquier restauración |
| Reserva adicional del sistema | 12 | SO, crecimiento ajeno y emergencias; debe permanecer libre, no se preasigna a la aplicación |
| Transferencia y staging | 1 | ZIP, extracción y tránsito del runtime; no copia de datos productivos |
| **Total planificado** | **56** | **60.129.542.144 bytes** |
| **Margen sin asignar** | **4,536** | **4.870.457.856 bytes**, además de la reserva de 12 GiB |

Se preservan los 31 GiB originales (2+8+1+20); se añaden explícitamente WAL, temporales, reserva y staging. Las bases y respaldos actuales ya ocupados se reflejan en el espacio disponible informado: no se vuelven a sumar como espacio nuevo ni se eliminan para conseguir el margen. Su crecimiento futuro sí consume la reserva.

Esta previsión permite preparar la instalación inicial vacía, no garantiza capacidad para 65 DVR durante un plazo fijo. Con 15 minutos hay 6.240 verificaciones de DVR por día si se habilitaran 65; cada una puede producir varias filas e índices. Antes de activar se medirán bytes/ciclo y tasa WAL/backup en un entorno autorizado, proyección, retención y margen. No se habilita purga automática ni se limita historia eliminándola.

**Previsión no equivale a límite aplicado.** No hay volúmenes/quotas comprobados, ni presupuesto duro del WAL por base. `max_wal_size` puede superarse y la retención por archivado/replicación puede ampliar pg_wal; los temporales también dependen de procesos concurrentes. No se configura max_wal_size ni se borran WAL. Ver [WAL PostgreSQL16](https://www.postgresql.org/docs/16/runtime-config-wal.html) y [temporales y recursos](https://www.postgresql.org/docs/16/runtime-config-resource.html). El DBA debe revisar la retención/slots/archivado y consumo compartido antes de aprobar producción.

La prueba de restauración se mantiene en PostgreSQL independiente, fuera de este host; sus datos no se presupuestan en estos 56 GiB. Si se propone restaurar aquí o importar datos reales, se necesita un presupuesto nuevo. Antes de cada copia, prever simultáneamente copia vigente + nueva + parcial y salida externa verificada. Nada del plan modifica respaldos de Soporte.

## Estado de requisitos pendientes

| Requisito | Estado / acción antes de instalar o activar |
|---|---|
| Capacidad bruta | Suficiente según 65 GB disponibles informados para los 56 GiB previstos; reconfirmar bytes y márgenes antes de la ventana |
| Montajes/quotas/I/O | PENDIENTE: la unidad exige mounts de aplicación/logs y journal; ampliar raíz no crea esos mounts ni cuotas. No quitar AssertPathIsMountPoint ni gates para arrancar |
| Node24 | Versión confirmada por usuario; faltan prueba funcional nativa, binario/ruta/procedencia/librerías aprobados y runtime dedicado. No actualizar Node global |
| PostgreSQL16 | Versión confirmada; faltan ensayo nativo aislado, roles/ACL exclusivos, límites de sesión, custodia y restauración. No tocar lp_soporte ni su base restaurada |
| systemd | CPU/RAM/PIDs/swap, slice/journal, BPF y io.max deben comprobarse en kernel. PostgreSQL/Nginx compartidos no quedan limitados por la slice Node |
| HTTPS backend | PENDIENTE CA y leaf con SAN monitor-backend.internal/loopback; Nginx verifica CA/SNI. Nunca desactivar validación TLS |
| DNS/HTTPS cliente | PENDIENTE FQDN exclusivo, certificado confiable para Tauri, permisos de lectura y renovación. No reutilizar arbitrariamente dominios/certs de Soporte |
| Secretos | AES/token nuevos para inventario vacío, perfiles DBA separados y permisos mínimos, siempre fuera del ZIP. No reutilizar secretos de desarrollo/instancia22 |
| Operación/recuperación | PENDIENTE aceptación, backup externo/custodia, recuperación funcional y ventana. No ejecutar el laboratorio 6.5.6 en este servidor |

El ZIP conserva las propuestas 6.5.8 sin relajar CPU, RAM, tareas, red, permisos o SQL. Sus documentos internos describen el espacio anterior de 28 GB y su presupuesto base de 31 GiB: son históricos. Este informe externo y storage-budget.json actualizan exclusivamente la evaluación de capacidad; no se reempaqueta ni se cambia el SHA aprobado. El resultado `storageGiBMinimumBeforeWalAndReserve:31` del verificador sigue siendo correcto como subtotal, no como presupuesto completo. `installationApproved:false` también sigue siendo correcto.

## Integridad comprobada en esta etapa

- ZIP: `artifacts/la-plata-linux-6510.zip`, 1.728.374 bytes.
- SHA-256: **e3121dde2ad245aee922a9c817c2fb1b08e4863683b159839cf70ef7930d16b2**, idéntico al de 6.5.10 y al sidecar.
- ID: `20261102T193324Z-f7f40ee5`.
- Manifest SHA-256: `923e5cfbf8ff4f4db903d3e9ce3be1487253cd9ad82829d5f6a4c00e05e6ab94`.
- 894 entradas ZIP POSIX, sin rutas de escape ni duplicados; 893 archivos del manifiesto verificados después de una extracción temporal nueva.
- Esquema: `8448646b8b53d0dd947d2ce446b8ec3ea8d14dd5afff02e1126221f6e26b6695`; backend/src y migraciones del ZIP coinciden con originales locales. No hay migraciones nuevas.
- Verificador incluido: integridad/exclusiones correctas; no se considera prueba nativa ni permiso de instalar. No se ejecutó backend, SQL o solicitud DVR para verificarlo.

No se recompila ni se redistribuye una salida draft. Solo ZIP y SHA finales se transfieren; leer este informe local junto con el procedimiento 6.5.10 antes de seguir las fases históricas de instalación.

## Siguiente comando de transferencia — ejecutar manualmente, no ejecutado aquí

Desde PowerShell local:

```powershell
powershell.exe -NoProfile -File 'C:\Proyectos\la-plata-it-monitor\deployment\linux\production-6511\Transfer-Package.ps1' -Transfer
```

Sin `-Transfer`, el mismo comando solo verifica el SHA local y muestra destino, sin abrir red. El modo Transfer verifica hash fijo y sidecar, exige el known_hosts previamente aprobado en `%TEMP%\laplata-653-known-hosts`, solicita credenciales directamente en OpenSSH y utiliza SSH/SCP con comprobación estricta de identidad. Huella esperada: **SHA256:gMI6Vkuk+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A**. Si falta/cambia la clave, verificar por consola/administrador y detenerse; no aceptar ni descargar una clave automáticamente.

El script crea únicamente `/home/lpsupp/la-plata-monitor-staging-6511` nuevo con umask077 (modo0700), copia ZIP/SHA y verifica en Ubuntu el hash fijo y el sidecar. Si ya existe esa ruta o es symlink, aborta sin borrar ni sobrescribir: revisar intentos previos. Los prompts SSH pueden aparecer para cada conexión; no guardar ni enviar contraseñas. No usa sudo, instala, extrae, modifica unidades, toca PostgreSQL ni inicia procesos del proyecto. Solo se ejecutó el modo local durante esta preparación.

Los comandos SCP exactos internos, después de preparar identidad/opciones y staging, son:

```powershell
& scp.exe @sshOptions $zip $shaFile 'lpsupp@10.0.111.140:/home/lpsupp/la-plata-monitor-staging-6511/'
```

Las variables/options completas están en Transfer-Package.ps1; no ejecutar esa línea aislada sin inicializarlas. Si falta SFTP/unzip o hay error de auth, detenerse sin instalar herramientas ni cambiar políticas SSH. No se habilita WinRM ni SSH en ningún otro equipo.

## Comprobación en Ubuntu tras la copia autorizada

Abrir SSH con la identidad verificada usando los mismos sshOptions del script o las opciones completas del procedimiento 6.5.10. Dentro de la sesión, ejecutar el bloque; termina ante error. Solo crea la extracción bajo el staging nuevo del usuario, no una instalación:

```bash
set -eu
cd /home/lpsupp/la-plata-monitor-staging-6511
printf 'e3121dde2ad245aee922a9c817c2fb1b08e4863683b159839cf70ef7930d16b2  la-plata-linux-6510.zip\n' | sha256sum --check -
sha256sum --check la-plata-linux-6510.zip.sha256
test ! -e bundle
test ! -L bundle
umask 077
mkdir bundle
unzip -q la-plata-linux-6510.zip -d bundle
/usr/bin/node bundle/linux/production-6510/verify.cjs "$PWD/bundle" --require-target-runtime
```

Resultado esperado: ID/schema/893 archivos anteriores, `integrityVerified:true`, `targetRuntime:true`, `installationApproved:false`, `monitoringEnabled:false`, `nativeValidation:pending`. El flag solo verifica Linux x64/Node24 del proceso; no abre base, sockets HTTP, backend ni DVR. Si `/usr/bin/node` falta o no es Node24, registrar bloqueo; no cambiar alternativas globales ni omitir el flag. No ejecutar herramientas privilegiadas desde staging del usuario: la futura instalación requiere copia root-owned revisada en ventana aparte.

## Primera instalación y checks antes de activación

Preparación inicial acordada: base nueva `laplata_monitor_prod` y roles lp_monitor_* exclusivos; nada se ejecuta ahora. No importar base o AES del monitor anterior. Inventario/credenciales/destinos ISAPI vacíos, sucursales/DVR deshabilitados, control globalfalse sin leases, commissioning phase=empty. Servicio independiente instalado **inactive/disabled**, sin enable/start, timer o monitoreo; vhost inicial solo lectura y red backend solo loopback8443. El backend de la sucursal22 continúa fuera del alcance.

Checks documentados, para autorizaciones posteriores:

1. Antes de iniciar: identidad de base/rol, SQL smoke de lectura, globalfalse, inventario vacío, permisos/rutas, espacio/inodos/mounts, unidad validada y estado inactive/disabled; Nginx renderizado con DNS/CA/certs aprobados y `nginx -t`, sin reload actual.
2. No es posible probar salud HTTP de un servicio detenido. Después de autorizar explícitamente un primer start sin monitoreo: ejecutar health.cjs existente con token desde archivo protegido, CA/SAN válidos, PostgreSQL listo y scheduler disabled/paused; revisar loopback8443, acceso remoto HTTPS y restricciones API. No llamar diagnósticos ni grabaciones.
3. Límites cgroups/BPF/I/O y cierre SIGTERM/recuperación se acreditan con simulados en un Ubuntu independiente; no forzar fallos de PG ni OOM en este host. La aprobación de transferencia no sustituye estas pruebas.

Reversión preparada: si solo se transfirió, conservar staging/hash para revisión, sin limpiar automáticamente ni tocar servicios. Si en una futura ventana se instala el monitor y falla aceptación, recuperar únicamente sus enlaces/unidades/vhost/versión según el expediente, mantener globalfalse e inventario vacío; no borrar nuevas bases ni restaurar dumps sobre datos intactos, ni habilitar Soporte automáticamente. Nunca parar PG/Nginx globales, borrar backups o modificar lp_soporte. Para cambios de esquema, restauración por desastre o corte desde la instancia22 se requiere plan y autorización propios.

## Archivos y pruebas de esta etapa

Creados: este README, storage-budget.json y Transfer-Package.ps1. Modificados: únicamente enlaces de documentación raíz/Linux. El ZIP/SHA, backend/frontend, migraciones, configuraciones, credenciales y entregables anteriores permanecen intactos.

Comprobado localmente: extracción y manifiesto del ZIP, coincidencia de fuentes/SQL, cálculo exacto 56 GiB y margen, parser PowerShell y ejecución por defecto sin transferencia. La suite completa de 472 pruebas es evidencia de 6.5.10, no una nueva prueba nativa. No hubo SSH/SCP, instalación, migraciones, cambios de servicios, consultas DVR, activación o push en 6.5.11.
Verificación final 6.5.11: prueba específica de paquete/ZIP reejecutada, **6 aprobadas**, cero fallos/omisiones. **108 archivos protegidos sin cambios** por SHA-256. Se comprobó otra vez el SHA del ZIP final y el parser/modo local del helper; el modo Transfer permanece sin ejecutar.
