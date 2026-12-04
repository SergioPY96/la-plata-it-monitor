# Procedimiento preparado: decisión de instalación pendiente

**No ejecutar todavía en producción.** El ensayo completo con el guardián no aprobó. Los siguientes comandos son el procedimiento posterior a superar esa validación y recibir autorización de instalación. No usar los resultados SQL parciales como NATIVE-VERIFIED.json.

## Identidad del paquete

- ZIP: `la-plata-linux-phase11-019-020-20261126-r1.zip`.
- SHA-256 ZIP: `6c59716162913c86a5f872061d394dd76525b66306659ae50259a33bb53a088e`.
- SHA-256 MANIFEST.json: `46466dc1db1b00bd89d47134a70218aa989e4f0f8e22907cec6c29884ca2d310`.
- Backend: Fase 1.1 r3, sin cambios; actualizador: r1 del 26/11/2026.

## Transferencia posterior a autorización

En PowerShell local:

```powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor'
Get-FileHash 'artifacts\la-plata-linux-phase11-019-020-20261126-r1.zip' -Algorithm SHA256
scp 'artifacts\la-plata-linux-phase11-019-020-20261126-r1.zip' lpsupp@10.0.111.140:/home/lpsupp/la-plata-linux-phase11-019-020-20261126-r1.zip
```

Introducir contraseñas únicamente en OpenSSH/sudo. En Ubuntu, comprobar primero el ZIP contra el hash de este informe aprobado:

```sh
set -eu
ZIP=/home/lpsupp/la-plata-linux-phase11-019-020-20261126-r1.zip
printf '%s  %s\n' 6c59716162913c86a5f872061d394dd76525b66306659ae50259a33bb53a088e "$ZIP" | sha256sum --check -
PKG=/var/lib/la-plata-it-monitor-pilot/staging/phase11-019-020-r1
sudo test ! -e "$PKG"
sudo install -d -o root -g root -m 700 "$PKG"
sudo python3 -m zipfile -e "$ZIP" "$PKG"
MANIFEST_SHA=46466dc1db1b00bd89d47134a70218aa989e4f0f8e22907cec6c29884ca2d310
sudo /usr/bin/node "$PKG/updater.cjs" preflight --manifest-sha256="$MANIFEST_SHA"
```

El hash externo del ZIP debe comprobarse **antes** de extraer como root. La extracción no sustituye la validación interna del manifiesto ni de los permisos. No continuar si el baseline cambió o algún control rechaza la operación; no editar BASELINE.json sobre el servidor para forzar compatibilidad.

## Respaldo y ensayo previo

1. Conservar el release actual, su manifiesto, deployment.json, el paquete anterior y los procedimientos de recuperación. No exportar secretos al proyecto ni alterar las configuraciones existentes.
2. Ejecutar `prepare` y luego `restore-proof.py --run`, según README.md del paquete. El backend permanece activo en esta fase.
3. Revisar la restauración del respaldo exacto recién generado. El restaurador no lee bases de otras aplicaciones y utiliza otro clúster PG16, socket privado, PrivateNetwork y límites de recursos. No admite una restauración en la base fuente.
4. Proveer únicamente un recibo nativo revisado del mismo paquete, updater, policy y release. Debe demostrar el arranque HTTPS, programador, guardián real, rechazo de alteraciones y rollback automático con el backend anterior funcionando en 020. **Este trabajo no produjo ese recibo; sigue siendo el bloqueo de instalación.**

## Aplicación y comprobaciones

Una vez superados esos pasos y autorizada la pausa:

```sh
sudo /usr/bin/node "$PKG/updater.cjs" apply --manifest-sha256="$MANIFEST_SHA" --confirm=UPDATE_MONITOR_SCHEMA_019_020
sudo systemctl is-active la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-network.service la-plata-it-monitor-pilot-guard.timer la-plata-it-monitor-pilot-backup.timer
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/profile/guard.cjs status
```

Revisar APPLIED.json y POST-MIGRATION.json de `/var/lib/la-plata-it-monitor-pilot/monitoring-update-019-020`. Deben conservarse intervalos, habilitaciones, destinos, credenciales cifradas y datos anteriores. Revisar índices válidos, permisos runtime/backup sobre monitoring_executions, cola, leases y conexiones; no ejecutar diagnósticos manuales ni activar dispositivos para comprobar la navegación.

## Reversión

El fallo de una comprobación posterior a la parada inicia recuperación automática. Para una reversión posterior explícita:

```sh
sudo /usr/bin/node "$PKG/updater.cjs" rollback --manifest-sha256="$MANIFEST_SHA" --confirm=ROLLBACK_MONITOR_KEEP_020
```

Vuelve al código anterior conservando 020, copia su SQL al manifiesto del release de reversión, mantiene el toolingHash y obtiene una nueva autorización persistente mediante las herramientas existentes. No restaura una instantánea antigua sobre datos nuevos, ni borra tablas o historial. Comprobar ROLLBACK-VERIFIED.json, HTTPS y guardián antes de dar por recuperado el servicio.

Ante fallo doble: mantener exclusivamente el monitor detenido, conservar evidencias y solicitar revisión. No modificar PostgreSQL global, nftables, secretos o políticas para conseguir el arranque. No eliminar automáticamente locks supervivientes a un corte ni directorios de preparación existentes.

El cliente Windows r4 no requiere cambios para esta transición. Los sondeos de 60 segundos y confirmaciones rápidas continúan fuera del alcance.
