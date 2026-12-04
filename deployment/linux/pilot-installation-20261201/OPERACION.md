# Operación y reversión — componente CAS instalado

Release validado: `20261201T114325Z-99deeb1d`. El observador está preparado y NO activado. No cambiar los otros 61 DVR ni grabaciones, relojes o incidencias.

## Comprobación segura

```bash
sudo node /opt/la-plata-it-monitor-pilot/observer-0103/runner.cjs --check
sudo systemctl show la-plata-monitor-pilot-0103-observer.timer -p ActiveState,UnitFileState
```

El check consulta HTTPS, autorización, configuraciones 5/11 y SQL almacenado; no activa ni ejecuta ISAPI. El timer debe seguir inactive/disabled mientras no exista autorización nueva.

## Activación posterior: no ejecutada ni autorizada por este informe

Revalidar el release exacto, guardián, recursos, baseline, versiones condicionales, intervalos 900 de 5/11 y ausencia de cambios ajenos. Designar responsable que revise las notificaciones locales. Preparar APPROVAL.json protegido root 0600 con approved=true únicamente tras recibir esa autorización: release exacto, durationSeconds=86400, targets=['5','11'], referencia verificable y validUntil futura que limite el inicio. No editar PLAN.json o INTEGRITY.json fuera del procedimiento protegido ni fabricar recibos.

La CLI de activación, para esa fase futura, es `sudo node /opt/la-plata-it-monitor-pilot/observer-0103/runner.cjs --activate --confirm=ACTIVATE_PILOT_0103_24H`. El propio mecanismo persiste claves y ventana antes de cambiar intervalos y habilita su timer. No ejecutar PATCH manuales ni habilitar el timer por separado. Registrar inicio/cierre reales de STATE.json y conservar la evidencia.

## Criterios y recuperación del piloto

P95 de despacho≤5 s; máximo≤30 s (crítico>60 s); cola≤10; conexiones≤8; ningún duplicado ni lease vencido sin recuperar; cadencia horaria≤450 s; RAM backend≤384 MiB y CPU≤15% de un núcleo. Para cada objetivo: mínimo 20 comprobaciones antes de evaluar latencia/tasa, P95≤min(2000 ms, 1,25×baseline), timeouts>2% con al menos 2 eventos y muestra mínima20. Tres strikes suaves consecutivos requieren reversión; fallas críticas detienen el avance. Huecos>90 s se conservan como falta de evidencia. Los umbrales efectivos son los del PLAN.json protegido.

Al terminar 86400 s o ante degradación, el observador revierte 300→900 por DVR con su versión/Idempotency-Key original. Un 412 conserva el cambio ajeno y notifica, sin reintento con una versión adoptada. Si PostgreSQL/HTTPS no están disponibles, el estado conserva rollback pendiente para reintentar al recuperar; revisar OPERATOR-REQUIRED.json y journal. No restaurar una base antigua ni sobrescribir configuraciones ajenas para resolverlo.

## Reversión del código instalado

El instalador ensayado ya ofreció rollback automático durante apply; no fue necesario. El release anterior `20261130T200922Z-8a63665d` y su manifiesto se conservan. Para un fallo crítico del código usar únicamente el rollback protegido del mismo workspace, con recibos auténticos vigentes, integridad y ausencia de conflictos comprobadas:

```bash
sudo node /var/lib/la-plata-it-monitor-pilot/staging/backup-stream-production-r4-20261130/cas/code-update.cjs rollback --manifest-sha256=5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc --confirm=CODE_ONLY_KEEP_020
```

Conserva esquema 020, datos y tooling de respaldo corregido. La evidencia nativa del instalador vence 24 horas después de 2026-11-30T19:27:26.487Z; después debe renovarse mediante un ensayo real, no editando su fecha. Esa vigencia es un gate de instalación/rollback de código: no expira el backend en ejecución ni impide la reversión de intervalos del piloto mediante su API/autorización vigente.

Si se revierte código, mantener el observador detenido/deshabilitado y sin marcador: su expectedRelease dejará de coincidir y no debe activarse. Conservar código, estado y evidencia; preparar otra línea base antes de un nuevo intento. No retirar la corrección del respaldo ni eliminar releases/copias anteriores.
