# Validación 6.5.12 — evidencia local y pendientes nativos

Preparación local en Windows, Node22.17.1, PostgreSQL18 temporal y Edge real. No se conectó a10.0.111.140 ni se instaló/inició nada allí. No se modificaron backend/src, frontend, migraciones001–010, .env, secretos o datos de Soporte; paquete6510 inmutable.

## Ejecutado

- Suite completa mediante `node backend/scripts/test-replacement.cjs`: **482 aprobadas**, 348 backend/134 escritorio, cero fallos/cancelaciones/omisiones. PostgreSQL temporal con puerto, credenciales y base únicos, DVR simulados; clúster detenido al finalizar. No hubo acceso a base operativa ni dispositivos reales.
- Nueve pruebas nuevas linux-single-host.test.js: presupuesto y umbrales; datos desconocidos; escaneo con límites; ruleset nft/UID/hash y mutación; CPU/memoria/swap/PIDs/io.max; streaming de backup/hash/reserva y procesos simulados que exceden límite; unidades/proxy; paquete/gestor sin efectos; hash incremental del binario Node.
- Después de la suite se reejecutan las pruebas de empaquetado6.5.10/6.5.12 ante la extensión compatible del compresor compartido y las exclusiones adicionales de configuraciones privadas. No se suman esos casos duplicados al total482. Se verifica que ambos perfiles comprimen con rutas POSIX y no sobrescriben destinos.
- Builder reutiliza buildRelease y npmci offline/ignore-scripts, lock e integridad, sin addons nativos/PS/EXE, UI/Tauri/tests, certificados, claves, secretos o datos respaldados. Nueva entrega no contiene perfiles/unidades658/6510; solo bibliotecas compartidas necesarias y perfil6512.
- No hay nueva migración. Los hashes SQL/source y el esquema siguen siendo originales. Archivo6510 conserva SHA e3121dde2ad245aee922a9c817c2fb1b08e4863683b159839cf70ef7930d16b2.

## Qué NO certifican esos tests

No se ejecutaron Node24/Linux, systemd255/cgroupv2, nft real, redBPF ni Nginx en este puesto. No se validó un arranque real del gestor, nft --check o permisosPOSIX/ACL/umask/AppArmor. Los modelos y reglas simuladas detectan regresiones, pero no acreditan paquetes bloqueados por el kernel ni throttling sobre LVM.

Quedan pendientes, en este MISMO Ubuntu en ventana autorizada (sin VM adicional): verificación del binarioNode24/hashes, controladorio/dispositivo real, pruebas de límites y efecto, parser/semántica/carga de tabla dedicada y sondas de loopback/fallos, persistencia trasreinicio, syslogUNIX del namespace/entrega y retención, HTTPS/SNI/CA, SQLroles/base exclusiva y restauracióntemporal aislada con recursos acotados. Nunca dirigir pruebas al clúster operativo/Soporte ni aDVR. No ejecutar el laboratorio656 original en este host ni forzar OOM/llenado de disco.

La aprobación root del hash de nftables debe seguir a revisión de reglas y sondas, no sustituirlas. La guardia inicial bloquea sin aprobación, datos, permisos, BPFalternativo y I/O verificables. Directorios/base no tienen cuotas duras; el sistema ofrece retención, límites de streaming, alertas/stop y márgenes, con riesgos compartidos explícitos.

## Paquete e integridad final

El manifiesto conserva formato stage6.5.5 por compatibilidad de lib/migrador, con deploymentStage6.5.12, ID/hashes propios e installationApproved=false. El SHA del ZIP final y manifiesto se registran en el informe externo artifacts/la-plata-linux-6512.REPORT.md para evitar referencia circular. Crear el ZIP no es autorización de instalar. Se debe extraer una copia nueva y validar todos los hashes/entradas antes de transferir; no reutilizar el paquete6510 ni sobrescribir su staging.

Archivos de esta etapa: deployment/linux/production-6512 (unidades, política, guardias, firewall, backupstreaming, gestor, verificador, docs); builder6512, prueba nueva y extensión backwardcompatible del compresor compartido. Solo se actualizan enlaces README de los perfiles anteriores; no sus implementaciones ni paquetes.