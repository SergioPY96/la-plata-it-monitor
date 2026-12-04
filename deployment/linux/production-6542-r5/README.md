# Actualizador adaptado a la base real 6.5.40

Esta entrega sustituye la propuesta r4c para la preparación de la actualización. No instala el perfil original 6.5.18 ni reemplaza herramientas, unidades, nftables, certificados o secretos. El código de aplicación es el payload verificado 6.5.42-r3 completo, con las migraciones 001–019.

El adaptador Node reutiliza las funciones de operación del procedimiento 6.5.32 que usó production-6540/server.py. Incluye esa fuente como legacy-6532.py con SHA fijo; la carga en memoria después de verificarla, en lugar de importar código root desde un directorio editable por lpsupp. Mantiene el patrón de release/manifiesto, autorización persistente y arranque del procedimiento 6.5.40.

## Condiciones obligatorias

- stage=6.5.40, adoptedStage=6.5.20 y bootHardeningStage=6.5.32.
- schemaHash=1e37e2866cdf2b58ab3689e0eafb24bd8c821fead38d7c2bcd93a39c95d537a7.
- toolingHash=53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0.
- Ledger exactamente 001–018 y todos sus checksums idénticos al nuevo payload; 018 y 019 tienen sus SHA fijados en policy.cjs.
- Linux root, Node 24, staging y antecesores root-owned sin enlaces ni escritura de grupo/otros. Paquete verificado contra SHA externo antes de ejecutar cualquier código suyo.
- La revisión y los hashes actuales se vuelven a comprobar antes de detener el backend.

## Fases, para una ejecución futura autorizada

Desde una extracción protegida del paquete (no desde /home/lpsupp ni /tmp):

    node audit.cjs .
    node updater.cjs preflight

preflight lee/verifica instalación, ledger y salud. No crea archivos ni detiene procesos. En este trabajo solo se preparó el adaptador local; no se ejecutó en Ubuntu.

    node updater.cjs prepare

prepare toma un respaldo mediante el servicio existente y crea BEFORE.json root-only en /var/lib/la-plata-it-monitor-pilot/production-6542-r5. Deja activo el backend. No ejecuta migraciones. Si queda una preparación incompleta, se investiga; no se elimina ni sobrescribe a la fuerza.

Antes de apply, completar la restauración REAL del respaldo exacto de BEFORE.json y un ensayo nativo de actualización/rollback bajo el perfil actual. Su evidencia debe ser producida/revisada por el operador autorizado, nunca inventada para pasar el gate:

- RESTORE-VERIFIED.json root:root 0600: at, packageManifestSha256, backupSha256, sourceDeploymentId, restored=true, isolated=true, productionModified=false, dataVerified=true, sourceFingerprint y restoredFingerprint iguales (SHA-256).
- NATIVE-VERIFIED.json root-only: at, packageManifestSha256, passed=true, postgresMajor=16, nodeMajor=24, guardianVerified=true, rollbackVerified=true.

Ambas evidencias caducan en 24 horas. Los recibos root-owned son evidencia administrativa confiada al operador; sus campos por sí solos no prueban una restauración. Esta entrega no contiene un generador de recibos positivos. El informe del ensayo debe conservar los registros y hashes que los respaldan.

    node updater.cjs apply --confirm=UPDATE_6540_6542_SCHEMA_018_019

apply obtiene el mismo lock de despliegue, valida nuevamente y pausa solo el monitor y sus timers durante la ventana sin backend. Aplica 019 con transacción, advisory lock, SET ROLE al owner del piloto, timeout y comparación de datos/configuración. No cambia global enabled ni las autorizaciones de dispositivos. Comprueba SELECT/INSERT/UPDATE individualmente para runtime y SELECT para backup. Luego instala código nuevo, conserva entradas linux/hashes, renueva la aprobación mediante authorization.cjs existente y arranca con el guardián y las dependencias actuales.

La pausa y la ejecución de SQL siguen el mecanismo de 6.5.40, que utiliza runuser postgres para la conexión local y SET ROLE lp_monitor_pilot_owner en la transacción. No usa credenciales del desarrollo ni se atribuye al manager original 6.5.18 una transición que este no admite.

Si falla después de iniciar la pausa, intenta recuperar el runtime 6.5.40 copiándolo a un release nuevo con 019 cuando esta ya se confirmó. No elimina la tabla nueva, no baja esquema y no restaura una base sobre producción. Si falla la recuperación, intenta detener solo el backend y devuelve error crítico para intervención.

    node updater.cjs rollback --confirm=ROLLBACK_6542_KEEP_019

rollback permite recuperar tras un corte entre escrituras de metadatos/selector, usando BEFORE.json y el ledger real. Rechaza una base de despliegue o tooling ajenos. Toda recuperación debe validar integridad y salud; la disponibilidad después de un corte solo se declara tras la prueba nativa pendiente.

## Límites de esta entrega

La adaptación y las pruebas locales no equivalen a instalar ni a validar root/systemd en Ubuntu. El ensayo nativo y el respaldo cifrado real siguen pendientes; apply permanece bloqueado sin esa evidencia. No hay DVR físicos necesarios para validar esquema, permisos, HTTPS y rollback: usar fixtures y simuladores sin salida a redes reales.
