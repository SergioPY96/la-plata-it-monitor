# Procedimiento para revisión — sin instalación autorizada en esta etapa

Producción, Windows r5, los intervalos y los DVR no se modifican con este ensayo. Los comandos de aplicación siguientes son para una futura ventana expresamente autorizada, después de revisar `INFORME.md` y sus resultados finales.

## Artefacto

Paquete: `artifacts/la-plata-linux-backup-stream-20261130-r4.zip`.

SHA-256: `e47b3f1bcf6a2a4aae6482971a04fa467a34eac446adde7c5d737a595ddddbbd`.

Manifiesto exterior: `2b6bb98610aa3739515ff68f8e74cc04987baeb427ac4353fa7407622d2dce89`.

Manifiesto CAS: `5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc`.

El build verifica íntegramente el paquete aprobado anterior y genera un segundo ZIP idéntico. Las revisiones r1/r2/r3 se conservan como intentos anteriores; no son los artefactos finales. El recibo nativo válido se entrega fuera del ZIP, vinculado a estos hashes. Tiene vigencia de 24 horas y debe renovarse si vence antes de instalar. No cambiar su fecha a mano.

## Requisitos previos

- Verificar el release instalado y su manifiesto completo: esquema 020, versión Fase 1.1 y tooling `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0`.
- Archivo `bounded-backup.cjs` con SHA-256 `db87190b414f651547ec9e51bc9a6b0a65803ae83855c98593d29d7050a4fab9`.
- Guardián, HTTPS, permisos, certificados, autorización persistente y límites vigentes. No admitir un estado degradado para continuar.
- Conservar releases, manifiestos y respaldos previos. No borrar parciales o locks sin comprobar que no haya un proceso activo y registrar su custodia.
- Espacio para restauración aislada: al menos 24 GiB libres al inicio; reserva mínima de 20 GiB durante restauración.
- Respaldos CMS de hasta **192 MiB cifrados** para el decodificador ensayado, limitado a 1 GiB. Un archivo mayor queda bloqueado explícitamente: no se trunca ni se compara por muestreo. El límite de creación de respaldos de 8 GiB no significa que ese volumen haya sido validado para restauración con este presupuesto.
- Presupuesto separado del backend: respaldo 192 MiB; decodificador 1 GiB; PostgreSQL temporal 384 MiB; clientes de comparación 96 MiB. Dimensionar la suma y la carga existente antes de ejecutarlo en un servidor compartido. No introducir la decodificación dentro de un padre limitado a 128 MiB. El cifrado conserva su plazo de 30 minutos. La recuperación aislada tiene un plazo de 60 minutos por restauración y una vida máxima de 3 horas para el cluster, conservando los límites de CPU, RAM e I/O.

## Transferencia y staging

En PowerShell local, comprobar antes de transferir:

```powershell
Get-FileHash -Algorithm SHA256 'C:\Proyectos\la-plata-it-monitor\artifacts\la-plata-linux-backup-stream-20261130-r4.zip'
scp 'C:\Proyectos\la-plata-it-monitor\artifacts\la-plata-linux-backup-stream-20261130-r4.zip' lpsupp@10.0.111.140:~/monitor-backup-stream-r4.zip
```

En una futura sesión Ubuntu, comprobar el archivo recibido mediante `sha256sum`. Congelar una copia root 0600 y extraer en un directorio nuevo root 0700 bajo `/var/lib/la-plata-it-monitor-pilot/staging/`, rechazando rutas absolutas, `..`, enlaces y entradas inesperadas. No extraer sobre `/opt` ni sobre una versión anterior. Verificar nuevamente el manifiesto exterior antes de ejecutar. No transferir claves o archivos DPAPI.

## Sucesión protegida del tooling

El respaldo original no puede producir una copia actualizada por el OOM demostrado. La primera operación es una corrección estática de un único archivo de tooling, con copia verificable del código anterior, manifiesto y reversión automática. No modifica datos SQL. Hace una pausa controlada del backend para publicar el nuevo manifiesto y renovar la autorización mediante el mecanismo existente. No modifica el guardián, políticas, unidades ni presupuestos del respaldo.

Con `STAGE` apuntando a la extracción protegida y un recibo nativo externo protegido y vigente:

```bash
sudo node "$STAGE/backup-update.cjs" preflight \
  --manifest-sha256=2b6bb98610aa3739515ff68f8e74cc04987baeb427ac4353fa7407622d2dce89

# Solo en la ventana autorizada; el recibo debe ser el auténtico del ensayo.
sudo node "$STAGE/backup-update.cjs" apply \
  --manifest-sha256=2b6bb98610aa3739515ff68f8e74cc04987baeb427ac4353fa7407622d2dce89 \
  --confirm=BACKUP_STREAM_ONE_FILE_ONLY \
  --native-evidence=/ruta/root/protegida/main-NATIVE-VERIFIED.json
```

La operación debe dejar tooling `eecbb6d4a9c02556729915bc5065f972a5b5914ccf99062b0e56090c6e7b1840`, backend anterior funcionando, guardián conforme y ajustes SQL idénticos. No copiar el archivo suelto ni editar hashes de manifiestos instalados. Un fallo durante esa operación provoca recuperación automática del código anterior; si también falla la recuperación, se detiene exclusivamente el monitor y se conserva la evidencia para intervención.

## Respaldo, restauración y actualización del backend

Antes del nuevo respaldo, revisar el lock residual del OOM anterior. Únicamente con el tooling corregido ya atestado, detener temporalmente el timer de respaldo propio y comprobar servicio inactivo/fallido, MainPID=0 y ausencia de pg_dump/OpenSSL de esa unidad. Verificar que el lock sea regular, root, modo0600 y vacío; conservar su inode/fechas/hash y renombrarlo dentro del mismo directorio `/run` a un nombre nuevo protegido. No eliminarlo ni operar si hay proceso activo, enlace, contenido o propietario inesperado. Reactivar el timer propio después de la custodia y validar el resultado. Este paso requiere un precheck fresco: no asumir que el lock de producción continúa en el mismo estado observado anteriormente.

1. Ejecutar el preflight CAS y `prepare` con el manifiesto CAS fijado. `prepare` invoca el servicio de respaldo original, ahora con la corrección atestada. Debe terminar con éxito, sin OOM ni lock residual.
2. Validar el SHA-256 incremental del CMS y su metadata protegida. Comprobar que el tamaño cabe en el rango validado antes de descifrar.
3. Ejecutar `cas/restore-proof.py --run` en una unidad de orquestación con presupuesto explícito y suficiente. El programa crea un cluster PostgreSQL 16 independiente, con red privada, sin TCP y socket privado; restaura dos bases del mismo CMS y compara todas las tablas por cursor de 256 filas, índices, restricciones, funciones, secuencias y objetos grandes. No compara contra un histórico de producción que sigue cambiando.
4. Exigir `RESTORE-VERIFIED.json`, sin límite de filas ni muestreo, con checksum del respaldo y manifiesto correctos. Conservar el recibo nativo CAS auténtico en el workspace que indica `code-update.cjs`; no fabricar aprobaciones.
5. Aplicar únicamente después de esos controles:

```bash
sudo node "$STAGE/cas/code-update.cjs" preflight \
  --manifest-sha256=5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc
sudo node "$STAGE/cas/code-update.cjs" prepare \
  --manifest-sha256=5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc
# Entre prepare y apply: restauración íntegra y recibo nativo verificable.
sudo node "$STAGE/cas/code-update.cjs" apply \
  --manifest-sha256=5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc \
  --confirm=CODE_ONLY_KEEP_020
```

No se ejecutan migraciones. Comprobar HTTPS con CA e identidad verificadas, guardián, programador, timers, inventario y todas las configuraciones; los DVR 01/03 deben continuar a 900 segundos. No instalar/activar el observador ni abrir el piloto con estos comandos.

## Reversión

El actualizador del backend conserva el release previo y revierte automáticamente si falla una comprobación obligatoria. Mantiene esquema 020, datos e intervalos. La corrección de respaldo permanece atestada al volver al backend anterior.

Para una reversión manual del **backend**, con el workspace y recibos del despliegue y su vigencia verificados:

```bash
sudo node "$STAGE/cas/code-update.cjs" rollback \
  --manifest-sha256=5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc \
  --confirm=CODE_ONLY_KEEP_020
```

La recuperación automática del **tooling** durante su instalación está ensayada por separado. El rollback CAS conserva el hotfix. Si fuera necesario retirar también el hotfix, primero recuperar el backend anterior mediante el rollback CAS. Después, verificar ausencia de cambios concurrentes, guardián y recibo nativo vigente y ejecutar el rollback específico:

```bash
sudo node "$STAGE/backup-update.cjs" rollback \
  --manifest-sha256=2b6bb98610aa3739515ff68f8e74cc04987baeb427ac4353fa7407622d2dce89 \
  --confirm=RESTORE_PREVIOUS_BACKUP_TOOLING \
  --native-evidence=/ruta/root/protegida/main-NATIVE-VERIFIED.json
```

Esta operación valida el manifiesto, el runtime y las configuraciones antes de recuperar el archivo anterior y reatestar. No modifica SQL. Recupera también la limitación conocida del cifrado anterior; no reintentar respaldos grandes con esa versión sin corregirla nuevamente. No restaurar archivos o manifiestos a mano.

No restaurar una base vieja sobre la operativa para revertir código. No desactivar TLS, guardián, atestaciones o políticas para completar un arranque.
