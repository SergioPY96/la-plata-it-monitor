# ETAPA 6.5.32 — Estabilización del arranque automático en Ubuntu

**Implementación y validación:** 09/11/2026, zona America/Asuncion (UTC−03).  
**Proyecto:** `C:\Proyectos\la-plata-it-monitor`.  
**Servidor:** `10.0.111.140` / `lpticketsti`, Ubuntu 24.04.4 LTS.  
**Instancia y base:** `la-plata-it-monitor-pilot` / `laplata_monitor_pilot`.  
**Release:** `20261109T142057Z-57998797`, etapa 6.5.32.

## Resultado

Se implementaron las correcciones por SSH y se ejecutó **un reinicio real de Ubuntu**, sin iniciar manualmente los servicios después. La política de red, el guardián, su temporizador, el backend y el temporizador de respaldos recuperaron automáticamente su funcionamiento. HTTPS desde Windows volvió a responder con TLS 1.3 y validación de CA e identidad del servidor.

Se comprobaron nuevas ejecuciones automáticas de los DVR 08 y 65 y un respaldo cifrado posterior al reinicio. Los diagnósticos siguen informando las incidencias reales de los equipos; su ejecución satisfactoria no significa que todas las cámaras estén sanas.

Esta validación acredita el reinicio normal ensayado. No garantiza disponibilidad ante daños de disco, cortes eléctricos, pérdida de VPN, certificados vencidos o una revocación de seguridad: el bloqueo preventivo sigue vigente.

## Causa y evidencia

### Timeout de la unidad de red

El journal conserva el fallo del 07/11/2026:

- Inicio de `la-plata-it-monitor-pilot-network.service`: **17:56:58**.
- Timeout: **17:57:28**, exactamente al vencer `TimeoutStartSec=30`.
- El fallo impidió completar la cadena de dependencias y activó la unidad de bloqueo.

La unidad ejecuta Node y verifica la integridad del despliegue antes de instalar o aprobar su tabla nftables. Ese trabajo estaba limitado al **5 % de un CPU**, además de los límites de I/O heredados. El plazo de 30 segundos era insuficiente durante el arranque.

La prueba nueva confirma la diferencia: el 09/11 el mismo servicio completó su arranque en aproximadamente **71 segundos**, desde **11:24:28 a 11:25:39**, manteniendo sus límites de recursos. Con el plazo anterior habría vuelto a fallar. En el arranque previo con el sistema ya en funcionamiento había terminado en unos cuatro segundos. No se atribuye una duración exacta a cada operación interna porque la instrumentación anterior no la registraba.

### Error `scan_limit`

El journal del guardián registra `scan_limit` el **09/11 a las 09:12:15**. La función original usaba ese mismo mensaje para tres situaciones: plazo agotado, exceso de elementos visitados y exceso de elementos en cola.

El árbol observado antes de la corrección contenía **23.876 elementos**, por debajo del máximo de **100.000**. Con un plazo de escaneo de solo **10 segundos** y CPU limitada al 5 %, la evidencia es consistente con agotamiento de tiempo; no hay un registro anterior que permita medir el tiempo exacto de ese escaneo fallido. El conjunto del guardián tardó unos **21 segundos** en el arranque nuevo.

Se corrigió el presupuesto temporal y se añadieron diagnósticos que distinguen `deadline`, `entries` y `queue`, con cantidad de elementos, tiempo transcurrido y límites aplicados. El cronómetro del escaneo ahora es **monotónico**, para que un ajuste del reloj del sistema no produzca un falso timeout.

### Temporizador de respaldo detenido

Al conectar, el backend y el temporizador del guardián ya estaban activos, pero `backup.timer` estaba **habilitado e inactivo**. La unidad de bloqueo detiene expresamente backend, vigilancia y respaldos cuando falla el guardián. Habilitar un timer no lo vuelve a iniciar inmediatamente después de esa detención.

El backend ahora solicita también el temporizador de respaldo al arrancar. Se habilitó por separado el temporizador del guardián para el arranque de Ubuntu. Las detenciones por seguridad continúan funcionando.

## Cambios implementados

| Componente | Ajuste |
|---|---|
| Red | Timeout de 30 a **180 s**; espera a `network-online.target`; orden posterior a nftables si ese servicio está presente; reintento `on-failure` cada 15 s, máximo tres intentos dentro de 30 minutos |
| Guardián | Timeout de 45 a **180 s**; dependencia explícita `Requires=postgresql@16-main.service`; mantiene orden después de PostgreSQL y de la red propia |
| Escaneo | Plazo por área de 10 a **60 s**; reloj monotónico y diagnóstico específico; máximo de 100.000 elementos conservado |
| Backend | Dependencias explícitas de PostgreSQL y red propia; solicita el temporizador de respaldo; conserva comprobación de atestación antes de ejecutar |
| Vigilancia | Timer activo y habilitado; mantiene la comprobación a los 60 s de inactividad del guardián |
| Respaldo | Timer activo y habilitado; conserva `Persistent=true` y horario diario de 02:30 con los márgenes existentes |
| Atestación | Vigencia máxima de **120 a 240 s**, coherente con el mayor tiempo acotado de comprobación |
| Despliegue | Manifiesto de integridad actualizado, release anterior conservado y nueva revisión auditada de autorización persistente |

La atestación de cuatro minutos permite completar las comprobaciones sin caducar prematuramente. **Amplía el margen de antigüedad aceptado** respecto de los dos minutos anteriores; no implica desactivar el control. Una comprobación fallida sigue activando el bloqueo y una atestación demasiado antigua sigue siendo rechazada.

Se conservaron los límites de CPU, RAM, procesos, swap e I/O, incluido el 5 % de CPU del guardián. No se vaciaron cachés del host ni se omitieron verificaciones de integridad, TLS, permisos, almacenamiento o destinos autorizados.

## Validación del reinicio real

Se ordenó el reinicio a las **11:24:10**. Identificadores de arranque:

- Anterior: `eb783da3-3fb8-41ee-8940-231249a9aca0`.
- Nuevo: `aface4c0-cadd-4842-8b37-7779276dff85`.

| Hito del arranque nuevo | Hora local |
|---|---|
| Inicio de la política de red | 11:24:28 |
| Red finalizada correctamente | 11:25:39 |
| Primera comprobación del guardián finalizada | 11:26:00 |
| Backend disponible, `ready=true`, scheduler activo | 11:26:03 |

El sistema recuperó disponibilidad unos **113 segundos después de solicitar el reinicio**. También continuó accesible después de cerrar SSH e invalidar la sesión sudo de mantenimiento. No se enviaron órdenes de inicio o reinicio de las unidades del monitor para obtener este resultado después del arranque.

Estado verificado posteriormente:

- Backend y red: **active/enabled**.
- Guard.timer y backup.timer: **active/enabled**.
- Guard.service: comprobaciones periódicas satisfactorias; es una unidad `oneshot` y queda inactiva entre ejecuciones, lo cual es normal.
- Backend: **cero reinicios inesperados** (`NRestarts=0`).
- PostgreSQL, Nginx y SSH: activos; ninguna unidad fallida en la consulta.
- HTTPS Windows: cinco pruebas aprobadas antes y cinco después del reinicio.

## Continuidad de sucursales y dispositivos

Se conservaron exactamente las habilitaciones previas: DVR 65, DVR 08, DVR 61 y computadora 65 activos para el monitoreo existente; DVR 01 deshabilitado. No se habilitaron otras sucursales ni se ampliaron destinos.

Para validar dentro de una ventana acotada, **se adelantó una vez `next_due_at` exclusivamente en los DVR 08 y 65**, tanto para diagnóstico como para grabaciones. El planificador normal de Ubuntu ejecutó los trabajos. No se cambiaron intervalos, políticas, perfiles horarios ni habilitaciones. Las fechas anteriores y la acción están registradas en `VALIDATION-DUE*.json`.

| Sucursal | Comprobación automática | ID | Finalización local | Resultado observado |
|---|---|---:|---|---|
| 65 | Diagnóstico ISAPI | 4609 | 11:27:08 | OK, categoría normal |
| 65 | Grabaciones | 4652 | 11:27:15 | Warning, categoría normal; resultado conservado |
| 08 | Diagnóstico ISAPI | 4618 | 11:27:09 | Crítico: canal **04 sin video**; HDD normal |
| 08 | Grabaciones | 4631 | 11:27:12 | Warning, `query_limit`: búsqueda parcial acotada |

Los canales 06–08 del DVR 08 siguen sin verificar. No se presenta un estado desconocido como una falla confirmada. El `query_limit` del DVR es distinto del `scan_limit` del guardián: no detuvo el servidor ni su vigilancia. No se incrementó el límite de búsquedas para ocultarlo.

Además, sin adelantar sus vencimientos, el DVR 61 ejecutó el check **4662** a las **11:33:30** y la computadora 65 el check **4671** a las **11:33:32**, ambos con ejecución completada. Evidencia: `LATER-OBSERVATION.json`.

Se mantuvieron los diagnósticos generales cada 900 segundos y las grabaciones de 08 y 65 cada 3.600 segundos, según las configuraciones existentes. Se conservaron la exclusión entre diagnósticos y grabaciones por dispositivo y los límites de concurrencia.

## Respaldo y conservación

Se generó un respaldo cifrado previo a la intervención y se verificó otro después del reinicio:

- Archivo posterior: `20261109T142718702Z-5f3a8a0b.dump.cms`.
- Fecha local: **09/11/2026 11:27:19**.
- Tamaño: **346.835 bytes**.
- Cifrado registrado: **CMS AES-256**.
- SHA-256 cotejado con archivo y metadatos: `3a6c1c5a563f5f805a1920abec0d798eb5c1e41b00e9b743af55275e2c7f4d1e`.
- `backup.service`: resultado satisfactorio, código de salida 0.
- Timer diario activo y persistente después del reinicio.

Todos los respaldos previos conservaron sus hashes. **No se hizo una restauración nueva** en esta etapa. No se trasladaron claves privadas ni contraseñas al proyecto.

Se compararon los hashes de configuración de Nginx, PostgreSQL y SSH y las reglas nftables ajenas a la tabla propia: quedaron iguales. Las 16 migraciones y sus checksums se conservaron; no hubo migraciones ni cambios en otras bases.

## Pruebas y limitaciones de las comprobaciones

| Grupo | Resultado |
|---|---|
| Nuevas pruebas de arranque, almacenamiento, permisos y diagnósticos | **13/13** |
| Regresiones de autorización persistente, perfil Linux, límites y guardián | **30/30** |
| Empaquetado offline y rechazo de secretos/alteraciones | **6/6** |
| HTTPS Windows antes del reinicio | **5/5** |
| HTTPS Windows después del reinicio | **5/5** |
| HTTPS Windows tras cerrar SSH | **5/5** |
| Reinicio real de Ubuntu | Recuperación automática aprobada |
| Ejecuciones automáticas reales de 08 y 65 | Cuatro resultados nuevos guardados |
| Respaldo posterior al reinicio | Cifrado, tamaño y SHA-256 verificados |
| Integridad, configuraciones, inventario y respaldos anteriores | Conservados |

Las pruebas HTTPS utilizaron Node en Windows con la CA interna pública, validación de cadena, identidad/SAN y TLS 1.2 como mínimo; negociaron **TLS 1.3**. También rechazaron una CA no confiable, una identidad incorrecta y una escritura sin autorización. Cada caso usa una conexión independiente para no reutilizar sesiones TLS.

Una comprobación inicial con curl/Schannel no pudo consultar la revocación de la CA interna (`CRYPT_E_NO_REVOCATION_CHECK`). No se cambiaron las políticas de Windows ni se desactivó la validación de certificados para superar ese error. La validación acreditada es la del cliente Node; no se declara una prueba nueva de la ventana Tauri ni una comprobación positiva de revocación.

Las primeras ejecuciones de pruebas detectaron dos ajustes del propio ensayo: rutas POSIX simuladas desde Windows y una vigencia antigua de 121 segundos codificada en la prueba histórica. Se corrigieron; los resultados finales arriba indicados no contienen fallos ni omisiones. También se agregó una espera acotada de disponibilidad HTTPS: una unidad `Type=exec` puede estar activa unos instantes antes de que la aplicación abra el listener.

## Archivos y operación

Cambios del proyecto:

- `backend/scripts/boot-hardening-6532.cjs`: transformación reproducible del perfil.
- `backend/scripts/build-linux-6518.cjs`: aplica esa transformación al generar el perfil del piloto.
- `backend/scripts/build-linux.cjs`: excluye la carpeta de evidencias 6532 del paquete general.
- `deployment/linux/production-6521/test-generated-guard.cjs`: prueba de atestación vinculada al plazo de la política.
- Esta carpeta: procedimiento `server.py`, copia del ajuste, pruebas y evidencias.

Cambios efectivos en Ubuntu: unidades base de red, guardián y backend; sus plantillas protegidas; `profile/policy.json`, `profile/storage.cjs`, `profile/guard.cjs`; nuevo manifiesto/release y revisión de aprobación. Los archivos anteriores permanecen en el respaldo de reversión protegido.

Comprobación operativa:

```bash
systemctl is-active la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-network.service
systemctl is-enabled la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-network.service
systemctl is-active la-plata-it-monitor-pilot-guard.timer la-plata-it-monitor-pilot-backup.timer
systemctl list-timers --all 'la-plata-it-monitor*'
sudo node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
```

El procedimiento conserva una reversión en `/var/lib/la-plata-it-monitor-pilot/production-6532/rollback` y su índice `ROLLBACK.json`. Para revertir los cambios de esta etapa, tras revisar que no haya despliegues posteriores:

```bash
sudo python3 /home/lpsupp/production-6532-upload/server.py rollback
```

La reversión restaura código, unidades, manifiesto y políticas anteriores y vuelve a registrar la autorización; conserva históricos, migraciones y respaldos. Reintroduciría los plazos anteriores y, por tanto, el riesgo conocido de timeout. No se ejecutó esa reversión en producción.

Evidencias principales: `BEFORE.json`, `PRE-REBOOT.json`, `POST-REBOOT.json`, `FINAL.json`, `AUTOMATIC-VALIDATION.json`, `AUTHORIZATION.json`, `UNIT-VERIFY.json`, los tres `windows-*.json` y los archivos TAP, dentro de `evidence/`.
