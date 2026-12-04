> FINALIZADO. Ver INFORME.md y FINAL-VERIFIED.json. El contenido siguiente es el checkpoint histórico anterior al cierre.

# Intervención autorizada — estado recuperable

La corrección del respaldo ya se aplicó en producción mediante la CLI protegida r4. Release actual `20261130T200922Z-8a63665d`; tooling `eecbb6d4a9c02556729915bc5065f972a5b5914ccf99062b0e56090c6e7b1840`. Código del backend Fase 1.1 y esquema 020 conservados. Backend y monitoreo recuperados después de la pausa autorizada.

Respaldo nuevo completado: `/var/backups/la-plata-it-monitor-pilot/20261130T201059648Z-b0890956.dump.cms`, 98.276.296 bytes; SHA-256 `ef73db4ea6ff4c07d8de4b40435e8482779dea6b8455b323ec1f0090f7a93e10`. Pico de RAM 134.270.976 bytes, dentro de 192 MiB; sin OOM. Lock anterior custodiado, no borrado.

La restauración integral está en curso, no aprobada todavía. Unidad temporal: `laplata-backup-stream-production-restore-20261130.service`; utiliza el script intacto `staging/backup-stream-production-r4-20261130/cas/restore-proof.py --run`. Clúster independiente sin TCP, socket privado, límites de CPU/RAM/I/O; el backend operativo permanece activo.

Evidencia remota: `/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130/`; recibo final de restauración previsto en `/var/lib/la-plata-it-monitor-pilot/pilot-cas-stream-update-20261130/RESTORE-VERIFIED.json`.

Para retomar tras una interrupción: recopilar estado de estas unidades y recibos, comprobar procesos y recursos antes de actuar. **No repetir apply, no generar otro respaldo, no borrar locks ni bases temporales y no ejecutar CAS apply.** Primero determinar si el ensayo existente terminó o sigue activo.

`STATUS.json` contiene la última lectura recopilada. El dictamen final solo será válido cuando existan `FINAL-VERIFIED.json`, `RESTORE-VERIFIED.json` e `INFORME.md` en esta carpeta. Este archivo es un checkpoint histórico y no sustituye ese dictamen.
