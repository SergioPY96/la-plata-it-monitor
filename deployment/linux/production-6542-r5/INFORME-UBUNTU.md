> Actualización: la instalación real se completó. Consultar [DESPLIEGUE-REAL.md](DESPLIEGUE-REAL.md); las limitaciones de ejecución descritas abajo corresponden al estado preliminar.

# Validación ejecutada directamente en Ubuntu

Fecha: 11/11/2026. Estado final acreditado a las 12:13:36 de Paraguay (15:13:36 UTC). Este informe sustituye el estado preliminar de ESTADO-UBUNTU.md.

## Acceso y ejecución

Se estableció una sesión SSH interactiva con lpsupp y elevación sudo mediante sus prompts nativos. No se escribieron contraseñas en scripts, argumentos de procesos, archivos de configuración ni informes. Se cerró SSH y se invalidó el timestamp sudo de esa sesión al terminar.

El paquete r5 transferido y el preflight real ya estaban preparados; se verificaron directamente sus resultados, el hash del respaldo y el estado de claves de restauración en el servidor. No se extrajo ninguna clave del servidor.

## Restauración real completada

- Respaldo: 20261111T144837946Z-529f6102.dump.cms, 1.947.491 bytes.
- SHA-256: 6777a44bfad6bf8cd6bb4cabb49b5e99635dbb3baae88446a3ae0b1079bc47ba.
- Descifrado CMS mediante pipe hacia pg_restore, sin dump descifrado en disco ni claves en argumentos/salida; solo rutas protegidas a las claves existentes.
- Clúster PostgreSQL 16 independiente, identificador distinto del operativo, sin TCP, en unidad temporal con PrivateNetwork, límites de CPU/memoria/I/O y directorio protegido.
- Restauradas 31 tablas y ledger exacto de 18 migraciones. Se compararon configuración estable y ciphertext con el origen, y las comprobaciones terminadas/eventos inmutables restaurados con sus filas en el historial vivo. Se verificaron constraints del snapshot restaurado.
- La huella documenta ese alcance: no afirma que los campos históricos mutables de incidencias/notificaciones coincidan con el estado posterior del servidor activo. El backup conserva sus valores de snapshot.
- No se inició un backend contra los datos restaurados. Su activación persistida se conservó como dato, sin ejecutarla.
- El clúster temporal se detuvo y su directorio se eliminó. RESTORE-VERIFIED.json contiene la evidencia real ligada al backup y manifiesto r5.

## Ensayo nativo de aplicación

Resultado final: **92/92 pruebas aprobadas, 0 fallidas, 0 omitidas**, con Node 24 y PostgreSQL 16. Incluyó detección de eventos HDD, transporte simulado, compatibilidad de canales/HDD/grabaciones, reloj e integración de 65 sucursales simuladas.

Los procesos del ensayo usaron red privada, credenciales ficticias y un clúster temporal; las rutas de secretos y PostgreSQL operativos fueron inaccesibles para esos procesos. Se mantuvieron CPUQuota=25%, MemoryMax=384M, swap=0 y límites de I/O. La salida no representa una prueba del adaptador privilegiado completo.

El primer intento tuvo 84 aprobadas y 4 fallos contabilizados: un fixture XML no transferido y dos subpruebas dependientes de un plazo por iteraciones insuficiente bajo CPU limitada (más el fallo de la suite contenedora). Se conservó el TAP inicial. Se añadió el fixture al ensayo y se corrigió el test para esperar por plazo máximo de 120 segundos, aguardando lotes de ticks, sin aumentar concurrencia ni recursos ni cambiar lógica de producción. El segundo intento aprobó 92/92.

La corrección local del test también pasó en PostgreSQL temporal de Windows: 8/8 de integración de 65 sucursales y 4/4 de API de escritorio. TEST-CHANGES.json registra las huellas del cambio; no se modificó el payload backend del paquete r5.

## Estado operativo final

- Backend: **6.5.40**, release 20261110T185314Z-7e729b7c.
- Ledger operativo: **18 migraciones**; 019 no se aplicó.
- Backend, servicio de red, guard.timer y backup.timer: activos y habilitados.
- Guardián actual: ok=true. Archivos de arranque comparados con BEFORE.json sin cambios.
- Preflight repetido: compatible=true, changed=false.
- No se ejecutaron nuevas consultas a DVR; el monitoreo existente siguió funcionando.
- Se conservaron paquetes, respaldos e historial. No se hizo push.

## Bloqueo que permanece

Falta el ensayo del **actualizador privilegiado completo**, su conmutación/recuperación real y el guardián para el candidato. NATIVE-CODE-TESTS.json lo señala explícitamente con guardianVerified=false y rollbackVerified=false; no se lo renombró ni presentó como NATIVE-VERIFIED.json.

El adaptador tiene rutas y unidades de producción fijas. Ejecutar una prueba de fallo/rollback con esas rutas en el servidor operativo podría interrumpir el servicio actual; estas pruebas de aplicación y restauración no demuestran ese comportamiento. Se requiere un clon/entorno de ensayo del perfil o una adaptación explícita y revisada de aislamiento para el adaptador completo antes de emitir el recibo nativo exigido. No se fabricó evidencia ni se eliminó el gate para permitir apply.

**Resultado: preparación y restauración acreditadas; aplicación nativa validada; despliegue de 6.5.42 todavía bloqueado.**

## Evidencia local

evidence/ubuntu-validation/ contiene RESTORE-VERIFIED.json, NATIVE-CODE-TESTS.json, TAP final/inicial y STATE-FINAL.json, descargados directamente por SCP. SHA-256 del ZIP de evidencia: 7c06749fa7129ba63fab253253969a311fbb6bf6f84042323daecf927453a9b6. No contiene dumps, claves ni credenciales reales.
