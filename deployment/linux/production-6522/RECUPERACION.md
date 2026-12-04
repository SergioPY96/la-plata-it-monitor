# Recuperación, persistencia y reversión 6.5.22

Estado final comprobado: backend y guard.timer inactivos/deshabilitados. Solo la unidad de red propia quedó habilitada, con su tabla de denegación y dependencias de journal/slice. No reejecutar run_server.py, native_simulation.py o finish_server.py: registran operaciones de una ejecución única y fases ya completadas.

## Revisar antes de un nuevo arranque autorizado

~~~bash
systemctl is-active la-plata-it-monitor-pilot.service
systemctl is-enabled la-plata-it-monitor-pilot.service
systemctl is-active la-plata-it-monitor-pilot-network.service
systemctl is-enabled la-plata-it-monitor-pilot-network.service
sudo nft -j -nn list table inet laplata_monitor_pilot
sudo nft --check --file /etc/la-plata-it-monitor-pilot/admin/monitor.nft
~~~

Esperado: backend inactive/disabled; red active/exited y enabled. Leer la aprobación protegida sin imprimir secretos: transport=blocked, hash normalizado de tabla f62e373cc3463af9b8c7b75b4ba8b0987b382f1e5f15bcffbe4379d3625881f4 y caducidad 06/11/2026 09:37:15 Paraguay. No renovar fechas/hash sin revisión administrativa. Certificado local vigente hasta 04/12/2026 09:37:14 Paraguay.

El próximo arranque manual solo debe hacerse con autorización, revisión de esas condiciones y éxito del guardián. La unidad del backend arranca sus dependencias y comprueba recursos/TLS/SQL; no usar la entrada genérica ni iniciar un segundo proceso Node por consola.

~~~bash
sudo systemctl start la-plata-it-monitor-pilot-guard.service
sudo systemctl start la-plata-it-monitor-pilot.service
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
~~~

Type=exec no equivale a disponibilidad inmediata: esperar salud con un plazo acotado, sin ignorar un fallo. Resultado esperado ready=true/scheduler_status=disabled/tlsVerified=true. No ejecutar enable ni activar el programador. El transporte DVR permanece bloqueado aunque el backend responda.

## Revertir solo los cambios propios si se autoriza

1. Detener backend y guard.timer del piloto y comprobar que no hay listener 9443 ni procesos del UID 999. No detener PostgreSQL, Nginx, SSH ni Soporte IT.
2. Para retirar exclusivamente la persistencia de red, revisar el enlace /etc/systemd/system/multi-user.target.wants/la-plata-it-monitor-pilot-network.service y deshabilitar esa unidad propia con systemctl disable. No deshabilitar nftables ni tocar enlaces ajenos.
3. Detener solo la unidad de red propia si corresponde. No tiene ExecStop de borrado: la tabla permanece para proteger el UID. Retirar únicamente inet laplata_monitor_pilot después de comprobar ausencia de procesos y autorizar esa retirada; jamás flush ruleset.
4. Revisar dependencias propias antes de detener journal del namespace y slice. Conservar base, inventario, secretos, copias cifradas, manifiestos y paquetes. No borrar ni restaurar bases como rollback de red.
5. Las políticas anteriores a esta etapa se conservaron root-only en validation-6522/*.before. No restaurarlas de forma automática: comparar estado actual, revisión/caducidad y manifiesto, con backend detenido. No editar hashes para ocultar diferencias.

## Restaurar datos

Se restauró correctamente el respaldo más reciente, 20261104T141434812Z-173b22f2.dump.cms (SHA 22a573ecab389a2331392a1f933711d5a187cbb161b898ddf9d531ee002077d5), en un clúster independiente sin TCP. Se verificaron 19 tablas, conteos, diez checksums y restricciones de monitoreo; los recursos temporales fueron retirados.

Para otra prueba usar un clúster nuevo independiente, socket privado, identidad comprobada y límites CPU/RAM/I/O/duración; descifrar solo por flujo y no restaurar sobre bases existentes. El respaldo inicial y el más reciente siguen conservados. No copiar AES o claves de recuperación al repositorio ni reutilizar claves de desarrollo.

La clave de recuperación y la AES están protegidas en el servidor; falta registrar custodio y copia externa segura. La disponibilidad de una clave en el mismo servidor no acredita recuperación ante pérdida total. No agregar credenciales reales hasta resolver custodia y transporte cifrado al DVR.
