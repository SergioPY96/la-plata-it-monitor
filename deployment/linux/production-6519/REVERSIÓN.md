# Reversión de la preparación6519 — no ejecutada

No hay servicios nuevos que detener, unidades instaladas que retirar, configuración Nginx/nft/SSH que restaurar ni SQL que revertir. No se instalaron ni habilitaron temporizadores. No ejecutar comandos de rollback del instalador6518: esta preparación no es un deployment administrado por ese gestor.

## Opción segura: conservar fuera de operación

Mantener el usuario laplata-monitor bloqueado/nologin y los directorios root-owned. No crear current, secretos, unidades o reglas. La preparación permanece inerte y conserva paquete/evidencia. Es suficiente si se pospone la fase siguiente.

## Si se autoriza retirar la preparación

1. Cotejar SHA del informe raíz adde15f9343693891d28d5ad3e62c46a8bdb24b42b86900d3c3d3e8c211710bb y los917archivos preparados. Confirmar que no hubo una fase posterior, que no existe current/configuración operativa, ningún proceso del UID999 y ninguna unidad/listener piloto. Si algo cambió, detener la reversión y revisar el nuevo alcance.
2. Inventariar únicamente las rutas creadas y la cuenta UID999/GID988 registradas en server-evidence.json. No utilizar comodines ni limpieza recursiva sobre /opt,/etc,/var/lib o /var/backups.
3. Con autorización específica, archivar la carpeta preparation-6519 y configuration-review en un destino NUEVO root-owned dentro del mismo ámbito, conservando contenido/permisos/evidencias. Resolver rutas absolutas y comprobar ausencia del destino/enlaces antes de mover. No eliminar el staging, ZIP, sidecar o copias anteriores.
4. Conservar private/admin y backups protegidos; están vacíos según esta etapa, pero verificar de nuevo y no borrar contenido si aparece. Una futura credencial o backup requiere su propio procedimiento de custodia.
5. Conservar por defecto el usuario técnico bloqueado. Eliminarlo sería otra acción autorizada, previa comprobación de procesos, dependencias y archivos UID/GID; no usar userdel -r ni eliminar el grupo o reasignar permisos por coincidencias de nombre sin inventario. Nunca tocar cuentas existentes o la de Soporte IT.
6. Repetir comparación de121configuraciones, reglas, rutas y servicios con el informe previo. No iniciar Soporte IT ni detener el monitor anterior como parte de esta reversión.

Esta reversión es deliberadamente conservadora: archiva la preparación y mantiene la trazabilidad; no elimina paquetes o respaldos. No se ejecutó durante6519.
