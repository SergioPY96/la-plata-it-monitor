# Continuidad y reversión de 6.5.21

No reejecutar run_server.py, native_simulation.py, finish_server.py ni sus variantes sobre un estado posterior: documentan una ejecución única, con colisiones y comprobaciones específicas. Los cambios operativos requieren verificar primero el estado real.

## Comprobación posterior al corte realizada

El 04/11/2026 a las 13:12:44 Paraguay se completaron las lecturas siguientes. Backend/timer inactive/disabled, ocho unidades propias inactivas, base íntegra y ambos respaldos verificados. La tabla runtime está ausente tras el reinicio y no se reaplicó. Kernel actual 7.0.0-42-generic: los límites efectivos se comprobarán en un próximo arranque autorizado. Evidencias recuperadas con SHA fijado; ver INFORME.md.

## Repetir solo las lecturas tras una interrupción futura

1. Recuperar SSH como lpsupp con la huella ED25519 previamente verificada; no aceptar una huella diferente sin comprobación independiente. No activar servicios como parte de la reconexión.
2. Consultar systemctl is-active/is-enabled para la-plata-it-monitor-pilot.service y su guard.timer; ambos deben estar inactive/disabled. Revisar ss -ltn y comprobar ausencia de 9443. Consultar solo metadatos y estado de PostgreSQL/Nginx/SSH/Soporte IT, sin iniciar ni reiniciar ninguno.
3. Como administrador, revisar FINAL.json, STATE.json y eventos en /opt/la-plata-it-monitor-pilot/validation-6521. Confirmar global=false, enabled=false, cero credenciales/targets/checks/leases del piloto y el dispositivo de inventario ID 1. No corregir diferencias con UPDATE improvisados.
4. Descargar /home/lpsupp/evidence-6521.zip mediante SCP con identidad SSH fijada. SHA esperado: 09697630b56fd36825d8bc12b133b5094a36f2ee85d042663380ebfd50c2ec49. Validar nombres y hashes antes de extraer. Solo contiene metadatos y registros propios; no copiar private/admin.
5. Si nftables perdió la tabla por reinicio, registrar ese hecho. No cargarla ni iniciar el backend automáticamente por encontrarla ausente. Revisar el render corregido, su alcance, aprobación/caducidad y procedimiento de pruebas antes de una próxima ejecución autorizada.
6. Comparar los hashes de tools/manifiesto: la instalación incluye correcciones trazadas de guardia, red y jerarquía cgroup. No sobrescribirla con el ZIP original ni tratar las diferencias aprobadas como un motivo para retirar controles.

## Reversión conservadora

El cierre anterior al corte dejó el piloto detenido y guardó las versiones previas de network.cjs, limits.cjs y monitor.nft en validation-6521. Conservar inventario, base, certificados, claves, copias cifradas y ZIP originales.

Ante un fallo crítico en un futuro arranque, detener solo la-plata-it-monitor-pilot.service y la-plata-it-monitor-pilot-guard.timer; verificar que no queden procesos del UID ni listener 9443. Revisar dependencias propias antes de detener journal/slice. No detener PostgreSQL, Nginx, SSH ni Soporte IT.

La tabla inet laplata_monitor_pilot es exclusiva. No ejecutar flush ruleset. Mantener su denegación mientras exista cualquier proceso del UID; retirarla únicamente tras comprobar ausencia de procesos/socket y autorizar la reversión de esa tabla. No modificar reglas ajenas ni rutas.

No restaurar automáticamente versiones anteriores del guardia o límites: volverían a introducir incompatibilidades comprobadas. Un rollback de herramientas debe restaurar también un manifiesto coherente, mantener el servicio detenido y volver a pasar las comprobaciones antes de arrancar. No cambiar hashes para silenciar un fallo.

No borrar el dispositivo registrado ni sus datos como limpieza de prueba. No eliminar bases, roles, claves, paquetes o respaldos. La reversión SQL de 6.5.20, si se autorizara, exige NOLOGIN en los cuatro roles nuevos antes de retirar sus reglas HBA; no restaurar archivos completos si otros administradores los cambiaron después.

## Recuperación

La copia inicial ya se restauró con éxito en un clúster independiente sin TCP y se retiró dicho clúster. Conservar esa evidencia. Para otra restauración, preparar un clúster temporal nuevo y acotado, verificar system_identifier distinto al operativo, socket privado, rutas y nombres exclusivos, y descifrar solo por flujo. No restaurar sobre la base piloto ni sobre lp_soporte o sus restauraciones.

La copia posterior al registro debe conservarse con su metadato y SHA; no se afirma que haya sido restaurada. Falta acreditar custodia externa de las claves. Ninguna prueba de recuperación debe implicar consultas a DVR, activación del motor ni uso de secretos de desarrollo.
