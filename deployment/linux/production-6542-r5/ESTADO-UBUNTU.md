# Preparación real en Ubuntu — 11/11/2026

Evidencia: salida de la consola SSH/sudo proporcionada por el operador, timestamp remoto 2026-11-11T14:48:26.028526+00:00. La descarga SCP del recibo local todavía no estaba completada al registrar este informe. No se copiaron contraseñas a scripts ni a informes.

## Acciones ejecutadas

- ZIP transferido a Ubuntu mediante SCP con comprobación estricta de identidad SSH.
- SHA-256 remoto coincidente: 64e0f43cced70172f3c023c0ee4b20150f016d6e804bdf1ca66246e8ddd9bd41.
- Extracción protegida: /var/lib/la-plata-it-monitor-pilot/staging/6542-r5-943bbc69217342a89044c61370a9efcf.
- audit aprobado: 894 archivos del payload/support verificados (895 incluyendo manifiesto).
- preflight real aprobado: compatible=true; stage=6.5.40; migrations=18; changed=false. El adaptador verificó la instalación/manifiesto vigente, las huellas, unidades, ledger y salud.
- prepare aprobado: prepared=true; serviceStopped=false; restoreAndNativeEvidenceRequired=true. Se usó el servicio de respaldo existente y se guardó BEFORE.json protegido en /var/lib/la-plata-it-monitor-pilot/production-6542-r5.

## Estado de la actualización

backendStopped=false; migrationApplied=false. No se ejecutó apply. El código activo continúa en 6.5.40; 019 y 6.5.42 no están instaladas. El monitoreo existente no fue detenido. No se consultaron DVR ni se modificaron reglas nftables, unidades instaladas o secretos.

La compatibilidad con la base real ya pasó una comprobación en el host. Esto no equivale a verificar la restauración del respaldo nuevo ni el rollback privilegiado del candidato.

## Bloqueo antes de apply

Faltan RESTORE-VERIFIED.json y NATIVE-VERIFIED.json con evidencia real según README.md. No crear esos recibos manualmente como aprobaciones sin ejecutar sus comprobaciones. El recibo debe estar vinculado al hash del respaldo exacto indicado en BEFORE.json y al manifiesto r5 instalado en staging.

La prueba de restauración debe usar un clúster temporal independiente, sin TCP/salida a dispositivos reales y sin alterar PostgreSQL operativo. El ensayo nativo debe acreditar PostgreSQL 16, Node 24, guardián y rollback reales en un entorno aislado; no se puede reemplazar por las pruebas locales Windows/PostgreSQL 18 ni por el ensayo anterior del paquete 6.5.40.

Hasta completar estos controles se conserva el servicio actual. No es necesario revertir el backend: solo se añadieron el archivo de transferencia, staging protegido, evidencia de preparación y un respaldo nuevo dentro de las rutas propias del monitor. Conservarlos; no borrar respaldos ni los releases actuales.
