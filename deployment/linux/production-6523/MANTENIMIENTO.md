# Operación del backend persistente del piloto

Servicio propio: la-plata-it-monitor-pilot.service, activo/enabled al cierre de 6.5.23. Monitoreo automático deshabilitado. No ejecutar Node por consola ni iniciar una segunda instancia.

## Consultas seguras

~~~bash
systemctl status la-plata-it-monitor-pilot.service --no-pager
systemctl is-enabled la-plata-it-monitor-pilot.service
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
sudo journalctl --namespace=la-plata-it-monitor-pilot -u la-plata-it-monitor-pilot.service --since today --no-pager
sudo nft -j -nn list table inet laplata_monitor_pilot
~~~

Salud esperada: ready=true, scheduler_status=disabled y tlsVerified=true. El guard.timer activo solo supervisa recursos/seguridad y se inicia como dependencia del backend. No activarlo ni habilitar monitoreo por separado.

## Plazos reales

Aprobación del piloto: 06/11/2026 09:37:15 Paraguay. Certificado local: 04/12/2026 09:37:14 Paraguay. Antes de renovar la aprobación, un administrador debe revisar alcance, transporte, recursos, certificados y destinos; registrar referencia/fecha y mantener el máximo admitido por el perfil. No hacer renovaciones silenciosas ni quitar caducidad.

Para cambiar ambas políticas de forma coherente, planificar una breve parada solo del piloto/timer, conservar copia root-only y permisos, actualizar únicamente campos aprobados y regenerar validaciones de red/guardia antes de reanudar. No modificar PostgreSQL, reglas ajenas o fechas para ocultar una falla. Si caduca o falla una condición crítica, el guardián bloquea/detiene el piloto.

## Acceso del cliente

Todavía no hay DNS/certificado aprobados. Para ensayos se utilizó un túnel SSH loopback, manteniendo el backend en 127.0.0.1:9443. Ejemplo con known_hosts ya verificado:

~~~powershell
ssh -N -o ExitOnForwardFailure=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$env:TEMP\laplata-653-known-hosts" -L 127.0.0.1:59443:127.0.0.1:9443 lpsupp@10.0.111.140
~~~

La URL de prueba es https://127.0.0.1:59443. El cliente nativo necesita confianza CA aprobada; el túnel no instala esa confianza. Las pruebas Edge usaron un adaptador Node que validó CA/SAN, sin desactivar TLS ni instalar una raíz en Windows. Preparar un nuevo endpoint con DNS/certificado/ACL aprobados y proxy HTTPS verificado cuando se autorice; conservar sitios anteriores.

## Parada y reversión propias

Ante falla crítica, detener únicamente el backend y su timer de guardia:

~~~bash
sudo systemctl stop la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.timer
~~~

Si se autoriza revertir el autostart, deshabilitar exclusivamente la-plata-it-monitor-pilot.service. Conservar la red propia mientras exista cualquier proceso del UID; no hacer flush ruleset. Eliminar/revertir únicamente el drop-in propio de orden después de revisar dependencias y guardar copia. No detener PostgreSQL, Nginx, SSH ni Soporte IT. Mantener base, inventario, claves y respaldos.

Restart=on-failure espera 30 s y limita tres arranques en cinco minutos. Si se alcanza el límite, investigar logs y guardias; no reducir límites ni resetear repetidamente para forzar un inicio inseguro. El orden del guardián incluye After=postgresql@16-main.service sin instrucciones para reiniciar esa base.

## Recuperación y custodia

La restauración del respaldo reciente se acreditó en 6.5.22, en un clúster independiente sin TCP. Las copias originales siguen intactas. Para otro ensayo usar un destino nuevo, aislado, acotado y con identidad distinta, sin sobrescribir bases existentes.

El usuario recibió en Documentos\La Plata IT Monitor - Custodia 2026-11-04 un paquete cifrado de la AES y la clave de recuperación del respaldo, con certificado público. receipt.json acredita descifrado en memoria, hashes y par de claves coincidentes. La carpeta Documentos está redirigida a un recurso de red; sus ACL son privadas y la clave receptora depende de DPAPI CurrentUser. Preservar también recuperación del perfil Windows. No se verificó recuperación desde otra cuenta o sin ese perfil.

El verificador .ps1 requiere firma corporativa antes de ejecutarse como archivo. No usar ExecutionPolicy Bypass, Invoke-Expression o un lanzador para eludir esa restricción. Solicitar revisión/firma a un administrador autorizado. El recibo de entrega no contiene claves y el repositorio no contiene el paquete cifrado ni la clave DPAPI.

No reejecutar run_server.py/finalize_server.py ni scripts de inyección de falla: son artefactos de una ejecución única. No repetir SIGKILL como operación normal.
