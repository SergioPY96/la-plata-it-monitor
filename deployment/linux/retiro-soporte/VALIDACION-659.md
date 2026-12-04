# Etapa 6.5.9 — Validación previa al retiro de Soporte IT

Fecha de preparación: 2026-11-02. **RETIRO NO AUTORIZADO.** No existe todavía evidencia de respaldo completo ni restauración funcional satisfactoria. La declaración de desuso no demuestra ausencia de integraciones o dependencias.

## Evidencia y dictamen

| Elemento | Evidencia disponible | Resultado / condición pendiente |
|---|---|---|
| Backend | Auditoría 6.5.4: `lp-soporte-backend.service`, Node.js, loopback 3000 | Candidato a baja reversible; confirmar estado, dependencias y rutas actuales |
| `soporteit.laplata.com.py` | Auditoría 6.5.4: Nginx HTTP/HTTPS, estáticos y proxy a 3000 | Se afectaría su web/API; propietario debe confirmar uso, integraciones y aceptación |
| `ticket.laplata.com.py` | Auditoría 6.5.4: otro vhost con estáticos y proxy al mismo backend | Se afectaría también; no suponer que sea una aplicación independiente ni que esté sin uso |
| PostgreSQL | Auditoría 6.5.4: clúster 16/main, puerto 5432, compartido | Conservar servicio, bases y roles; nombres efectivos de Soporte pendientes |
| Nginx y certificados | Compartidos; dos sitios identificados anteriormente | Conservar proceso global y renovaciones; diseñar mantenimiento por dominio |
| Jobs e integraciones | Sin inventario actual confirmado | Bloqueante; la búsqueda de referencias no demuestra ausencia de consumidores externos |
| Archivos y adjuntos | Rutas y almacenamiento externo no confirmados | Bloqueante para declarar completo el respaldo |
| Monitor sucursal 22 | Fuera del alcance | Confirmación de su operador pendiente; no disparar diagnósticos para comprobar continuidad |
| Respaldo / restauración | No ejecutados en esta etapa, conforme a la restricción | Bloqueante para autorizar desactivación |

**Viabilidad técnica: condicional, todavía no demostrada para ejecución.** La baja puede diseñarse como cambio de configuración reversible sin eliminar datos. El servidor no se considera disponible ni exclusivo del monitor hasta resolver las dependencias y medir su capacidad. No se autoriza detener Soporte con este informe.

## Auditoría actual preparada

`audit-readonly-659.cjs` utiliza únicamente módulos incorporados de Node. No importa ni ejecuta la aplicación auditada. Se transmite en memoria por SSH; no se copia el proyecto ni se crea un archivo de auditoría en Ubuntu. Requiere `/usr/bin/node` y utilidades ya presentes; si faltan o no hay permisos, informar la limitación, sin instalar ni cambiar políticas.

Consultas previstas:

- Propiedades seleccionadas de systemd: estado, unidad/drop-ins, usuario, directorio, dependencias, triggers y contadores. No se imprime `Environment` ni `ExecStart`.
- Metadatos del proceso de Soporte y de archivos de configuración identificados. Se extraen exclusivamente nombres de base/rol, clasificación del destino PostgreSQL, rutas de almacenamiento y categorías de integración. Contraseñas, tokens, valores SMTP y URLs con secretos se omiten.
- Directivas seleccionadas de los dos vhosts, rutas de estáticos/TLS, tipos y destinos de los entries. No se muestra configuración completa ni contenido de claves.
- Referencias de código y cron/unidades: archivo, línea y categoría; no comandos ni texto fuente. Exploración acotada; enlaces, wrappers, trabajos externos y almacenamiento remoto requieren revisión humana.
- Asociación de sockets PostgreSQL del PID de Soporte con `pg_stat_activity`; consultas a `pg_database` para candidatos identificados. Conexión local por socket, autenticación peer, sin contraseña y transacción `READ ONLY` con timeout de sentencia de 3 segundos. No se consultan tablas de negocio ni hashes de contraseñas. Esta auditoría de metadatos sí contacta el PostgreSQL operativo, según el alcance autorizado; no es el laboratorio 6.5.6.
- CPU, memoria disponible, memoria contabilizada del servicio y espacio libre. No se recorren los adjuntos para calcular tamaño ni se atribuye toda la RAM libre al servicio.

Límites: subprocesos con timeout de 6 segundos (8 para PostgreSQL), hasta 8 bases candidatas; configuración Nginx acotada a 160 visitas, código a 500 archivos/8 MiB y cron/unidades a 450 archivos. Límites alcanzados, errores o configuración dinámica se conservan como pendientes. No hay solicitudes HTTP, DVR, respaldos, migraciones, arranque, parada o recarga de servicios. La autenticación SSH/sudo y las consultas pueden generar los registros normales del sistema y consumo transitorio; no se promete ausencia absoluta de efectos de observación.

### Ejecución manual de solo lectura

La huella ED25519 verificada previamente por el usuario es `SHA256:gMI6Vkuk+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A`. El lanzador exige ese registro previamente aprobado en `%TEMP%\laplata-653-known-hosts`; si falta o no coincide, detenerse y verificar por un canal independiente. No aceptar una clave nueva automáticamente.

En PowerShell local:

```powershell
powershell.exe -NoProfile -File 'C:\Proyectos\la-plata-it-monitor\deployment\linux\retiro-soporte\Invoke-Audit659.ps1'
```

También se preparó una copia autocontenida para esta sesión: `powershell.exe -NoProfile -File "$env:TEMP\laplata-659-interactive.ps1"`. Usar uno de los lanzadores, no ambos simultáneamente. Introducir las contraseñas únicamente en los prompts interactivos de SSH y sudo; no guardarlas ni enviarlas al chat. El programa no incluye contraseñas. No se cambian políticas sudo; si se deniega, registrar la carencia de permisos.

Al terminar debe aparecer `Codigo SSH: 0` y el bloque `AUDIT_BEGIN=6.5.9` / `AUDIT_END=6.5.9`. Solo ese bloque se conserva localmente en `%TEMP%\laplata-659-inventory.txt`; es metadato interno y debe mantenerse en el expediente privado, sin publicarlo. El archivo `laplata-659-completed.txt` contiene el código de salida. Un cero sin marcadores se convierte en 254. Si se interrumpe la conexión, no asumir que hubo inventario completo.

**Estado de esta edición: auditoría preparada, resultado remoto pendiente.** Las observaciones 6.5.4 no se convierten en evidencia actual hasta revisar el nuevo JSON. Los objetos no identificados permanecen pendientes en el acta.

## Respaldo y prueba de restauración — preparación, sin ejecutar

El procedimiento completo está en las fases 1 y 2 del [plan](README.md). Antes de generar comandos específicos, el DBA debe confirmar nombres de bases, propietarios, extensiones, roles necesarios y si son compartidos; el dueño debe confirmar adjuntos, integraciones y configuración. No usar el script de backup del monitor sobre Soporte ni inventar nombres de bases.

La cobertura prevista comprende bases confirmadas, código/lock/runtime, estáticos, adjuntos, unidad/drop-ins, estados/enlaces de arranque, entries y configuración Nginx, permisos/propietarios y recuperación de secretos/TLS bajo custodia autorizada. La copia debe cifrarse y salir del host; manifiesto y hashes se cotejan contra catálogo protegido. No se expone un dump ni secretos en repositorio, chat o parámetros visibles.

Preparar un Ubuntu/PostgreSQL 16 independiente aprobado, nunca el clúster existente ni la VM Windows descartada. Restaurar en una base nueva de esa instancia, con recursos y disco suficientes. Bloquear integraciones salientes, correo, jobs y DVR antes de iniciar la aplicación restaurada. Verificar funcionalmente acceso, historial, secuencias, relaciones y recuperación de adjuntos con el responsable; registrar duración, herramientas, versiones, hashes y aceptación. Un listado de `pg_restore` no sustituye esa prueba.

Pendientes para hacer este ensayo reproducible: entorno aislado autorizado, inventario real, destino cifrado, custodio, capacidad y autorización de respaldo/restauración. No se emiten comandos con destinos supuestos y no se ejecuta el laboratorio 6.5.6 en producción. La prueba inicial se hace antes de parar nada; posteriormente una ventana autorizada deberá coordinar escritores y copia final coherente de base y archivos.

## Desactivación futura y reversión verificable

Solo después de una restauración satisfactoria y de cerrar el acta: mantenimiento explícito de ambos dominios preservando ACME/TLS, validación de configuración antes del reload autorizado, pausa únicamente de escritores/jobs exclusivos identificados, parada del servicio exacto, respaldo final coherente y conservación íntegra del estado original. PostgreSQL global, Nginx global y monitor 22 permanecen en servicio. No hay script de baja habilitado en esta entrega.

Para revertir: comprobar integridad del código, runtime, datos, adjuntos, secretos y permisos; recuperar exactamente entries/estados originales; validar configuración, recuperar solo el servicio y triggers afectados y comprobar ambos dominios, adjuntos, PG y continuidad del monitor 22. No restaurar un dump sobre bases que permanecieron intactas. Registrar pruebas y tiempo de recuperación; si aparecen datos nuevos o daños, detener la reversión automática y acudir al DBA.

Los criterios de aceptación están en el [plan](README.md) y requieren autorización futura para ejecutar cambios. La reversión está diseñada, todavía no probada operativamente.

## Recursos y riesgos

Detener Node podría liberar su memoria y CPU medidas, pero no elimina los datos, índices, adjuntos ni WAL. PostgreSQL puede seguir ejecutando mantenimiento; Nginx y sus certificados siguen siendo necesarios. No se presupuesta disco liberado y hacer respaldos locales reduce el disponible. La RAM contabilizada por systemd es una observación instantánea, no capacidad garantizada para el monitor.

Riesgos bloqueantes: consumidores/API externos desconocidos, jobs indirectos, DB/roles/archivos compartidos, custodia incompleta, falta de restauración funcional, defaults de Nginx que sirvan otro sitio y dependencia desconocida del monitor 22. Si no se resuelven, conservar Soporte sin cambios y evaluar otra instancia Ubuntu.

## Pruebas locales

- `node --check deployment/linux/retiro-soporte/audit-readonly-659.cjs`: sintaxis correcta.
- `node --test backend/test/support-retirement-audit.test.js`: **5 aprobadas**, cero fallos/omisiones. Cubren ocultación de secretos, URL PostgreSQL, datos no ejecutables de `.env`, URL proxy, identificadores y tokenización Nginx.
- Regresión local: `node --test backend/test/linux-deployment.test.js backend/test/linux-production-plan.test.js backend/test/support-retirement-audit.test.js`: **17 aprobadas**, cero fallos/omisiones, incluyendo las 5 nuevas. Sin PostgreSQL remoto ni DVR.
- Sintaxis del lanzador PowerShell validada con el parser de PowerShell 5.1. La ejecución real SSH/Linux queda pendiente del inventario.
- No se modificó lógica del backend/frontend, migraciones ni configuración operativa. No se ejecutaron respaldos, restauraciones ni diagnósticos DVR. Las pruebas anteriores del proyecto son evidencia histórica, no una restauración de Soporte.

Referencias: [alcance de pg_dump 16](https://www.postgresql.org/docs/16/app-pgdump.html), [selección de virtual hosts Nginx](https://nginx.org/en/docs/http/request_processing.html), [estados/dependencias systemd](https://www.freedesktop.org/software/systemd/man/255/systemctl.html).