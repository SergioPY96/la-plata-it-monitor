# Actualizador protegido 019 → 020

Adaptación puntual del flujo r5 del perfil 6.5.18. Conserva las herramientas instaladas, el guardián, nftables, límites de recursos, HTTPS y autorización persistente. El backend procede íntegramente del candidato Fase 1.1 r3; este sobre no cambia sus bytes ni los intervalos.

**Preparación no equivale a autorización de instalación.** Consultar el INFORME.md externo y sus evidencias antes de decidir. No ejecutar en producción mientras falte alguna validación obligatoria. El manifiesto indica expresamente `productionDeploymentApproved:false`.

## Condiciones

- Linux x64, Node 24, PostgreSQL 16 y baseline exacto de BASELINE.json, incluidos id, revisión, schemaHash y toolingHash.
- Ledger exactamente 001–019, todos sus checksums originales y 020 con SHA-256 fijado. Rechaza 018, 020 ya aplicada, divergencias y migraciones adicionales.
- Paquete íntegro en un directorio root, sin enlaces ni escritura de grupo/otros. SHA-256 externo del ZIP **y** MANIFEST.json, obtenidos del informe aprobado; no confiar únicamente en hashes contenidos en el propio ZIP.
- Backend, red, guardián y temporizador de respaldos activos/habilitados. La validación inicial no detiene servicios.
- Respaldo CMS nuevo, restauración independiente comprobada y recibo nativo de instalación/rollback del mismo código, con antigüedad máxima de 24 horas. No reutilizar los recibos de 018→019.

## Procedimiento posterior a autorización

1. Transferir el ZIP sin secretos a staging; verificar SHA-256 con `sha256sum`, revisar entradas y extraer en una ruta nueva controlada por root. Mantener los paquetes y releases anteriores. No ejecutar `npm install` ni sustituir las herramientas 6.5.18.
2. Definir `PKG` como directorio extraído y `MANIFEST_SHA` con el SHA-256 externo aprobado. Ejecutar, todavía sin parada:

```sh
sudo /usr/bin/node "$PKG/updater.cjs" preflight --manifest-sha256="$MANIFEST_SHA"
sudo /usr/bin/node "$PKG/updater.cjs" prepare --manifest-sha256="$MANIFEST_SHA"
sudo /usr/bin/python3 "$PKG/restore-proof.py" --run
```

`prepare` inicia solamente el respaldo cifrado existente y deja BEFORE.json en `/var/lib/la-plata-it-monitor-pilot/monitoring-update-019-020`, root 0700. Si esa preparación existe, detenerse y revisar; no sobrescribirla ni eliminarla automáticamente.

3. Revisar RESTORE-VERIFIED.json y disponer de NATIVE-VERIFIED.json root 0600 en la misma carpeta. El recibo nativo exige Ubuntu 24.04, Node 24, PG16, instalación completa, HTTPS, programador, guardián activo y rechazo de alteraciones, rollback automático, backend anterior compatible con 020, datos/intervalos conservados y restauración cifrada. Debe vincular SHA del manifiesto, updater, policy y árbol del release. **No generar un recibo afirmando pruebas no ejecutadas.**
4. Con autorización de pausa controlada, ejecutar:

```sh
sudo /usr/bin/node "$PKG/updater.cjs" apply --manifest-sha256="$MANIFEST_SHA" --confirm=UPDATE_MONITOR_SCHEMA_019_020
```

El actualizador vuelve a validar baseline, configuración y evidencias antes de detener exclusivamente el monitor y sus temporizadores. Usa transacción, bloqueo asesor, lock_timeout 5 s y statement_timeout 60 s; aplica solamente 020 y permisos sobre monitoring_executions. Publica un release nuevo, reatesta mediante la autorización existente y verifica salud HTTPS, agenda y protecciones antes de declarar éxito.

## Reversión

Ante fallo después de iniciar la parada intenta recuperar automáticamente el backend anterior. Conserva 020 si hubo COMMIT, publica un manifiesto coherente con ese esquema y obtiene nuevamente autorización del guardián. No ejecuta DROP, migraciones inversas ni restauración destructiva de la base. Para una reversión explícita autorizada:

```sh
sudo /usr/bin/node "$PKG/updater.cjs" rollback --manifest-sha256="$MANIFEST_SHA" --confirm=ROLLBACK_MONITOR_KEEP_020
```

Si falla también la reversión, el monitor queda detenido; no forzar el arranque ni alterar políticas para iniciarlo. Conservar logs, BEFORE.json, releases, manifiestos y respaldo CMS. Un lock superviviente a un corte requiere comprobar manualmente que no existe otro despliegue antes de recuperarlo; no eliminarlo a ciegas.

## Alcance del respaldo

El restaurador usa otro clúster PG16, red privada sin TCP, límites de recursos e I/O aprobados, y descifra directamente hacia pg_restore sin escribir un dump plano. Comprueba identidad distinta, ledger, configuración, credenciales cifradas y presencia byte-equivalente del historial inmutable archivado. Las filas mutables se recuperan al estado de la instantánea; no afirma que sean idénticas a su estado posterior en un sistema activo. El clúster temporal se detiene antes de limpiar exclusivamente su directorio.

No incluye secretos, certificados privados, cliente Windows ni cambios de configuración de DVR. No activa sondeos de 60 segundos, confirmaciones rápidas ni nuevos dispositivos.
