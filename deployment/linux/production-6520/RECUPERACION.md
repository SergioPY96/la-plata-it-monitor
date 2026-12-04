# Recuperación y reversión de 6.5.20

Este documento prepara acciones posteriores. No se ejecutó una restauración ni un rollback durante 6.5.20. No reejecutar provision_server.py ni los scripts de corrección: son artefactos de una ejecución única, con fases ya registradas.

## Respaldo disponible

/var/backups/la-plata-it-monitor-pilot/initial-6520.dump.cms y su metadato JSON. SHA-256 esperado: 4879fdeebc3eb3b534ac89d523adb84d016313b019c186870c872cacdc3eac69. Verificarlo antes de usarlo. Catálogo de 148 entradas comprobado; eso no demuestra restauración completa.

El certificado receptor y la clave de descifrado están en el directorio admin protegido. La clave debe custodiarse de forma cifrada fuera del servidor antes de considerar recuperables los futuros datos reales. Conservar también la clave AES del piloto por un canal seguro: una restauración SQL no recupera por sí sola credenciales ISAPI cifradas. No copiar ninguno de estos secretos al repositorio ni a informes.

Los respaldos posteriores deben usar la unidad propia de backup y su guardia, una vez autorizadas y validadas sus dependencias. No invocar bounded-backup desde una shell para eludir la validación de cgroup. La unidad no se inició en esta etapa.

## Restauración aislada pendiente

Preparar, con autorización específica, un clúster PostgreSQL independiente, acotado y sin acceso a DVR. No usar el clúster operativo ni recrear bases de Soporte IT. Revisar el comando restore-lab del backup.cjs desplegado y sus precondiciones antes de ejecutar: conexión loopback en puerto alto >=49152, perfil lp_monitor_pilot_restore_lab, base nueva vacía laplata_monitor_restore_<12hex>, identidad comprobada y credenciales exclusivas protegidas. Revisar la ubicación de la clave de restauración exigida por esa herramienta; no sustituirla por una clave de desarrollo.

Verificar el SHA del CMS, descifrar solo por flujo y restaurar con las restricciones de propietario/privilegios de la herramienta. Comprobar ledger, tablas, historial y global=false en la base restaurada. No iniciar backend, guardias de red ni consultas ISAPI para comprobar un respaldo. Registrar resultados y limpiar únicamente los recursos nuevos del ensayo autorizado; conservar la copia inicial y sus claves. La preparación del clúster y sus límites requiere revisión previa, no está ejecutada por este documento.

## Reversión conservadora

1. Confirmar el estado inactive/disabled del backend y timer propios. Si en una fase futura estuvieran activos, autorizar y detener exclusivamente unidades del piloto; nunca PostgreSQL, Nginx, SSH ni Soporte IT.
2. Conservar la base piloto, copia cifrada, secretos, metadatos, paquetes y release. No incluir DROP DATABASE, DROP ROLE ni borrado de respaldos como rollback predeterminado.
3. Antes de retirar el bloque HBA, cambiar a NOLOGIN únicamente los cuatro roles nuevos de login del piloto. Confirmar que no quedan conexiones de esos roles. Este orden evita que vuelvan a heredar acceso a otras bases por reglas generales/PUBLIC CONNECT.
4. Retirar solo las cuatro reglas HBA añadidas para estos roles. El respaldo anterior está en /etc/la-plata-it-monitor-pilot/admin/backups-6520/pg_hba.before. No restaurar el archivo entero si otros administradores lo cambiaron después: comparar hashes y aplicar una edición mínima. Validar pg_hba_file_rules y recargar PostgreSQL sin reiniciar ni modificar bases/ACL anteriores.
5. Si se autoriza retirar la instalación systemd, quitar únicamente las siete unidades y drop-ins propios identificados en INFORME.md, tras conservar copia y comprobar que están detenidos. Ejecutar daemon-reload. No alterar la unidad compartida systemd-journald@.service ni los namespaces ajenos.
6. No revertir rutas o firewall: 6.5.20 no aplicó reglas. Si una fase posterior lo hizo, revisar su acta y retirar solo la tabla exclusiva mediante el procedimiento aprobado de esa fase.
7. Mantener laplata-monitor bloqueado y sin shell. No deshabilitar controladores cgroup del sistema para revertir la prueba de I/O: no se cambiaron límites de PostgreSQL y la unidad transitoria ya fue retirada.

Revisar siempre los hashes/estados actuales contra la evidencia antes de ejecutar una reversión. Los cambios posteriores de otros administradores no deben sobrescribirse.
