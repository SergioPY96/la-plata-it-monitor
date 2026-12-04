# Seguimiento del bloqueo de respaldo — 30/11/2026

La corrección fue validada **únicamente en laboratorio**. Producción conserva su versión y requiere una ventana autorizada, preflight actualizado, custodia del lock residual y respaldo/restauración reales antes de actualizar el backend.

Ver [informe final](../backup-stream-validation-20261130/INFORME.md), [procedimiento](../backup-stream-validation-20261130/PROCEDIMIENTO.md) y [resultado verificable](../backup-stream-validation-20261130/RESULTADO.json).

Paquete exacto ensayado: `artifacts/la-plata-linux-backup-stream-20261130-r4.zip`.

SHA-256: `e47b3f1bcf6a2a4aae6482971a04fa467a34eac446adde7c5d737a595ddddbbd`.

75 pruebas aprobadas; dos restauraciones completas de 1.400.000 checks y 33 tablas; integridad de credenciales/configuraciones/historial comprobada. Cifrado bajo192MiB, decoder bajo1GiB, prueba sintética cercana a192MiB de CMS sin OOM. Actualización protegida, reversión automática y por CLI, reinicio y arranque en frío aprobados. No se activó el piloto ni se modificó Windows r5, Ubuntu de producción, DVR o intervalos.
