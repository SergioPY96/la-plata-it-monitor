# Etapa 6.5.23 — backend persistente y preparación del diagnóstico real

Servidor: Ubuntu 10.0.111.140, kernel 7.0.0-42-generic. Cuenta SSH lpsupp con identidad del servidor fijada. Fecha: 04/11/2026, horario America/Asuncion. Verificación final: 14:52:21 Paraguay.

## Resultado

El backend piloto quedó active/running/enabled en systemd, con salud HTTPS correcta, conexión PostgreSQL y monitoreo automático deshabilitado. Se verificaron reinicio ordenado, recuperación automática de una caída controlada y continuidad tras cerrar la sesión SSH original. No depende de una consola Windows ni de Tauri para ejecutarse.

El servicio conserva las condiciones de seguridad del piloto: la aprobación vigente vence el **06/11/2026 a las 09:37:15 Paraguay**. Debe renovarse administrativamente antes de esa fecha para continuar funcionando; el guardián detendrá el piloto si caduca. No se desactivó ese control ni se extendió silenciosamente la fecha. La habilitación de systemd conserva el arranque del servicio y sigue sujeta a la vigencia de su aprobación.

La custodia cifrada solicitada se entregó en Documentos y se verificó con el perfil Windows autorizado. El diagnóstico real sigue bloqueado: el DVR responde en TCP80 y rechaza TCP443; no hay canal cifrado aprobado. El acceso directo del cliente definitivo queda pendiente de DNS/certificado o un procedimiento aprobado de confianza de CA; el usuario confirmó que todavía no existen. Se probó la interfaz por túnel SSH con HTTPS validado.

## Cambios ejecutados directamente en Ubuntu

- Se cotejaron 907 archivos desplegados, manifiesto de herramientas, diez migraciones/checksums, permisos, cuenta nologin, certificados, política nftables y ambos respaldos cifrados. El inventario inicial permanecía deshabilitado.
- Se habilitó e inició exclusivamente la-plata-it-monitor-pilot.service. Su nuevo enlace es /etc/systemd/system/multi-user.target.wants/la-plata-it-monitor-pilot.service. La unidad de red propia ya estaba habilitada desde 6.5.22.
- Se probó un restart ordenado: el proceso cambió de PID 3954 a 4091 y recuperó salud con scheduler_status=disabled.
- Se verificaron UID/cgroup del proceso principal y se inyectó una única caída SIGKILL sobre ese proceso propio. systemd recuperó el backend con PID 4407 en 38,269 segundos; NRestarts pasó de 0 a 1. No se interrumpió ningún proceso de PostgreSQL, Nginx, SSH o Soporte IT.
- Se corrigió el orden de arranque del guardián mediante /etc/systemd/system/la-plata-it-monitor-pilot-guard.service.d/20-postgresql-ordering.conf, con After=postgresql@16-main.service. Se validó sintaxis y orden con systemd; se ejecutó daemon-reload sin reiniciar PostgreSQL. El generador local del perfil conserva la misma corrección para paquetes futuros.
- Se realizaron pruebas autenticadas dentro del servidor y una simulación nativa en un clúster PostgreSQL temporal separado, sin escucha TCP y con PrivateNetwork. Se eliminó únicamente ese clúster temporal propio al terminar.
- Se preparó y entregó un sobre cifrado con las claves de custodia, sin alterar las claves originales. Se retiraron solo las copias de entrega temporales de /home/lpsupp; permanecen la entrega externa, las claves originales y los respaldos de bases existentes.
- Se cerraron el túnel de prueba y la sesión SSH original. Una sesión nueva confirmó el mismo PID 4407, con PPid=1, active/enabled y salud correcta. Después se cerró también esa sesión, invalidando sudo temporal, y se dejó el servicio funcionando.

No se modificaron Nginx, rutas, reglas generales de firewall, roles/ACL de otras aplicaciones ni las bases de Soporte IT. No se ejecutaron migraciones sobre bases existentes. Los hashes y estados previos de esos componentes se cotejaron al final. No se activó monitoreo, no se enviaron credenciales al DVR, no se descargaron videos y no hubo push.

## Estado final

| Componente | Resultado verificado |
| --- | --- |
| Backend piloto | active/running/enabled; PID 4407 al cierre |
| Salud | ready=true, scheduler_status=disabled, tlsVerified=true |
| Escucha | Únicamente 127.0.0.1:9443 |
| Guard.timer | active, disabled como unidad independiente; se inicia como dependencia del backend |
| Red propia | active/exited/enabled; tabla exclusiva presente y sin cambios de alcance |
| Monitoreo automático | Global, sucursales y DVR deshabilitados |
| SQL piloto | Un dispositivo, cero checks, credenciales DVR, targets autorizados y leases |
| Incidencias y resultados reales | No se generaron diagnósticos ni observaciones ficticias |
| PostgreSQL/Nginx/SSH/Soporte IT | Configuraciones, permisos y estados anteriores conservados |

El timer activo verifica recursos, integridad y seguridad; no ejecuta diagnósticos de DVR ni búsquedas de grabaciones. El motor de monitoreo permanece bloqueado tanto por la fachada del piloto como por las restricciones SQL. No se habilitó el timer por separado.

## Persistencia, recuperación y límites

systemd mantiene Restart=on-failure, RestartSec=30s y límite de tres arranques en cinco minutos. La prueba de recuperación afectó exclusivamente al proceso Node del piloto y no se ejecutó durante escrituras ni diagnósticos reales. El reinicio y la recuperación quedaron registrados en el journal del namespace propio.

La permanencia se acreditó por el enlace de arranque, el proceso dependiente de PID1 y su continuidad después del cierre de la sesión SSH original. No se reinició Ubuntu para probar el arranque completo del host. La dependencia añadida al guardián ordena su ejecución después del arranque PostgreSQL cuando ese trabajo está programado, manteniendo el rechazo seguro si PostgreSQL no está disponible. No se agregó una orden para iniciar, reiniciar o detener PostgreSQL.

Se comprobaron los límites efectivos cgroup v2 del kernel actual:

| Ámbito | CPU máxima | MemoryHigh / MemoryMax | Procesos | Swap |
| --- | --- | --- | --- | --- |
| Slice propia | 50% de un CPU lógico | 512 / 768 MiB | 192 | 0 |
| Backend | 25% de un CPU lógico | 256 / 512 MiB | 128 | 0 |
| Journal propio | 5% de un CPU lógico | 32 / 64 MiB | 16 | 0 |

La slice mantiene en 8:0 lectura 20.000.000 B/s, escritura 10.000.000 B/s y 500/250 IOPS. Los hijos heredan esos límites. Los límites explícitos de PostgreSQL coincidieron con los de 6.5.22. No se repitió una carga de disco ni se cambió el cgroup de PostgreSQL. La pequeña prueba nativa de I/O y la restauración del respaldo reciente permanecen acreditadas por 6.5.22, con el mismo kernel.

## PostgreSQL, HTTPS y aplicación

Se verificaron las diez migraciones originales sin modificarlas y los dos SHA-256 de respaldo. El estado SQL del piloto permaneció idéntico al inicial: global=false, un dispositivo y cero sucursales/dispositivos habilitados, checks, credenciales, autorizaciones ISAPI y leases.

Se comprobaron CA, nombres/SAN, caducidad, permisos y salud HTTPS. Las pruebas negativas rechazaron una CA no confiable y un nombre de servidor incorrecto. El certificado local vence el 04/12/2026 a las 09:37:14 Paraguay. No se desactivó la validación de certificados.

La interfaz HTML/CSS/JS existente se ejecutó en Edge real, con un adaptador de prueba Node HTTPS que valida CA/SAN sobre un túnel SSH loopback. Abrió directamente el panel sin un login obligatorio, se conectó, consultó las sucursales y el DVR persistido y pasó error/reconexión. Las funciones administrativas se mantuvieron restringidas. El token administrativo se utilizó solo en memoria dentro de Ubuntu para comprobar las rutas protegidas; no se transfirió al cliente en esta etapa.

No se probó una ventana nativa Tauri ni se instaló la CA en el almacén Windows. El túnel prueba la comunicación y conserva el backend en loopback; el cliente nativo definitivo necesita confianza TLS aprobada. La administración y los diagnósticos simulados conservaron cobertura en la suite integral local con Edge y en la integración nativa. No se cambiaron formularios, autenticación, frontend, CSP ni credenciales para superar las pruebas.

El usuario confirmó la ausencia de DNS/certificado aprobados. No se inventó un FQDN, no se sustituyeron sitios de Nginx y no se abrió un listener público nuevo. El acceso directo estable del cliente sigue bloqueado por esa provisión pendiente; no se declara listo para uso final de Tauri.

## Respaldos y custodia externa entregada

Se conservaron y cotejaron los respaldos inicial y posterior al registro. La restauración real del más reciente se ejecutó y acreditó en 6.5.22: clúster independiente, 19 tablas/conteos, diez checksums y restricciones de monitoreo comprobados. En 6.5.23 no se restauró sobre la base operativa ni se repitió esa operación; se revalidó la integridad de las copias.

A solicitud explícita del usuario, se entregó en su carpeta Documentos:

Documentos\La Plata IT Monitor - Custodia 2026-11-04

La carpeta conocida de Windows está redirigida a \\192.168.11.103\Usuarios$\5200788\Documents. Esta ubicación es externa al servidor Ubuntu y está fuera del proyecto. Responsable autorizado: GRUPOBAUDELET\5200788, según la cuenta Windows y la indicación del usuario.

Contenido: clave AES del piloto, clave privada de recuperación del respaldo y certificado público receptor. No contiene contraseñas SSH, DVR o PostgreSQL, token administrativo ni claves privadas TLS. Las claves originales permanecen protegidas en Ubuntu.

La entrega usa AES-256-GCM y RSA-OAEP-SHA256. La clave privada receptora está protegida por DPAPI CurrentUser; la carpeta y todos sus archivos tienen ACL privada para la cuenta destinataria y SYSTEM. No se escribieron las claves entregadas en claro. Sobre cifrado SHA-256: b972eb457ebaf3a5fd86b2f0245adde1edfa745ef37c2af8f4d10467615140ee.

Se verificaron en memoria el descifrado por el perfil autorizado, los hashes de cada archivo, los 32 bytes de la AES y la correspondencia entre la clave de recuperación y su certificado. CUSTODY-RECEIPT.json y la copia receipt.json de Documentos registran la entrega y la comprobación sin valores secretos. Esa evidencia permite declarar entregada y verificada esta custodia específica; no se afirma recuperación desde otra cuenta o sin el perfil DPAPI.

Limitaciones: preservar el perfil/recuperación DPAPI y aplicar las políticas de respaldo del recurso de red. La verificación automática mediante el archivo Verificar-Custodia.ps1 fue bloqueada por la política corporativa de firma. Se dejó una nota y el script para revisión/firma del administrador; no se usó ExecutionPolicy Bypass ni se eludió el bloqueo. La comprobación en memoria de la entrega ya había sido satisfactoria mediante la operación autorizada. No se ejecutó una restauración de base de datos en el PC del usuario.

## Evaluación del transporte al DVR65

Desde Ubuntu se consultó únicamente la ruta y se realizaron conexiones TCP a los puertos 80/443 del destino autorizado 172.168.165.8:

- Ruta por 10.0.111.1, interfaz ens18.
- TCP80: conectado en 4,96 ms.
- TCP443: rechazado en 5,61 ms; no se inició una negociación TLS.
- No se observaron interfaces wg/tun/vti/ipsec en Ubuntu. Eso no prueba la ausencia de VPN en otros equipos; no se dispone de evidencia aprobada de cifrado de extremo a extremo.

No se enviaron credenciales, solicitudes ISAPI ni cambios al equipo. La política conserva transport=blocked y las listas autorizadas vacías; los intentos manuales de diagnóstico del backend siguen devolviendo 503 antes del transporte.

La solución definida y sus condiciones están en TRANSPORTE-DVR65.md: preferir HTTPS nativo verificado si el modelo/firmware lo permite y su propietario autoriza la configuración en una intervención posterior. Si no es viable, diseñar un túnel autenticado con extremos y último tramo controlados, evidencia verificable y aprobación explícita de HTTP protegido. No se habilitó ninguna opción ni se asumió compatibilidad HTTPS del firmware.

## Pruebas ejecutadas

| Grupo | Aprobadas | Fallas / omisiones |
| --- | --- | --- |
| Backend, PostgreSQL temporal local | 384 | 0 / 0 |
| Escritorio e integración local con Edge | 136 | 0 / 0 |
| Regresiones de red/cgroups/guardia generada | 9 | 0 / 0 |
| Integración nativa Node24/PostgreSQL16 con simulaciones | 30 | 0 / 0 |
| API autenticada y TLS dentro de Ubuntu | 8 | 0 |
| Interfaz pública en Edge contra Ubuntu permanente | 6 | 0 |

También pasaron reinicio ordenado, recuperación tras caída del proceso, independencia de SSH y verificación criptográfica/ACL de la custodia. El bloqueo de firma del .ps1 es una limitación documentada; no una prueba omitida que se declare aprobada. Los tests ISAPI usaron respuestas ficticias en un clúster privado separado, retirado al finalizar. No se guardaron resultados simulados en laplata_monitor_pilot.

La corrección de orden del guardián se validó con systemd-analyze verify y la propiedad After efectiva. Se repitió la suite completa después de incorporarla al generador del perfil. No hubo cambios del backend de aplicación ni de migraciones.

## Escalabilidad conservada

La aplicación general conserva el inventario por sucursal, múltiples DVR y capacidades variables, adaptadores Hikvision y la preparación modular de sondas livianas. backend/src/monitoring/light-probes.js sigue siendo una base pasiva para ampliar equipos; no se activó monitoreo de computadoras, routers, gateways, teléfonos o cámaras.

El perfil desplegado sigue restringido al DVR65: sus controles SQL permiten un único DVR activo y un destino concreto. No se retiraron esas restricciones para registrar 65 equipos en el piloto. La ampliación requiere una etapa autorizada de perfil productivo, destinos, intervalos, recursos y permisos; no se presenta esta instancia como monitoreo real de 65 locales.

## Evidencias, archivos y próximos pasos

Evidencia raíz: /opt/la-plata-it-monitor-pilot/validation-6523. Metadatos recuperados en evidence/server/, ZIP SHA-256 f1a3cea78e9a3ac80aea63acc54f48799ca9d5ba47cb28a7ed6d6d17f339eb6a, doce entradas cotejadas por lista permitida. No contiene las claves ni el sobre de custodia. La entrega cifrada está exclusivamente en Documentos y sus originales protegidos en Ubuntu.

Creada deployment/linux/production-6523 con plan, scripts de ejecución única, pruebas, recibo, informe y mantenimiento. Cambios locales: builder genérico y su prueba para excluir esta evidencia operativa; generador del perfil para ordenar guardia después de PostgreSQL; README. El cambio real del servidor se limita al enlace de autostart del backend y al drop-in propio de orden de arranque, además de artefactos de auditoría y entrega temporal. Paquetes aprobados, dependencias, frontend y migraciones intactos.

Pendientes concretos: renovar administrativamente la aprobación antes del 06/11/2026 09:37 Paraguay; aprovisionar DNS/certificado y confianza del cliente; aprobar un transporte cifrado al DVR; firmar el verificador de custodia conforme a la política del equipo y preservar DPAPI. No habilitar monitoreo ni ampliar dispositivos por haber quedado activo el servicio.

El backend persistente y la custodia externa quedaron comprobados. El acceso directo definitivo y el diagnóstico autenticado real permanecen bloqueados por sus requisitos pendientes.
