# Procedimiento protegido de la cuenta inicial de Soporte IT

**Diseño pendiente de implementación productiva. No ejecutar como instalación.** `lab/provision-model.mjs` valida la secuencia solamente en Windows y una base temporal con nombre/identidad fijos; rechaza Ubuntu y producción. No se entrega una CLI root operativa.

## 1. Preparación y autoridad

1. Registrar responsable autorizado, referencia de cambio, ventana, usuario normalizado propuesto (`soporte.it`), despliegue/esquema previstos y destinatario de recuperación. No crear cuentas de laboratorio en producción.
2. Verificar con el guardián el release, hashes y atestación. En conexión SQL local de mantenimiento, comprobar base exacta, esquema, propietario y ledger; no usar `DATABASE_URL` del entorno ni credenciales del runtime. Preparar únicamente el rol de aprovisionamiento del monitor, sin conceder permisos sobre otras aplicaciones.
3. La herramienta futura debe ser root-owned, no escribible por servicio/usuarios, sin enlaces ni rutas arbitrarias; invocación explícita, sesión TTY del operador, entrada sin eco, entorno saneado y bloqueo exclusivo. No aceptar contraseñas/códigos en argv, entorno, archivos de texto, stdout, historial de shell o mensajes de error. No habilitar registro de parámetros SQL sensibles.
4. Verificar el certificado público del destinatario y su huella por un canal aprobado. La clave privada de custodia no forma parte del release ni debe distribuirse a los clientes. El usuario custodio/destino real sigue pendiente de confirmación.

## 2. Preparar la cuenta, todavía deshabilitada

1. Solicitar contraseña dos veces por entrada protegida. Política candidata actual: 15–128 caracteres, máximo 512 bytes UTF-8. No hay contraseña inicial conocida ni se reutiliza una clave de DVR, dominio o SSH.
2. Calcular scrypt con sal aleatoria usando el núcleo revisado; no cambiar sus parámetros para obtener tiempos de respuesta. Generar códigos con CSPRNG, 32 bytes por código. Se propone un lote de ocho, pendiente de aprobar su política operativa.
3. En transacción limitada y con bloqueo de alta inicial, rechazar si existe cualquier cuenta, incluso deshabilitada. No usar UPSERT para sustituir contraseñas. Insertar cuenta `enabled=false`, hashes de recuperación y auditoría mínima, sin copiar los códigos a las tablas.
4. Generar un sobre CMS para el destinatario verificado, con usuario, identidad del servidor y códigos; nunca incluir la contraseña. Escribirlo mediante archivo temporal exclusivo, permisos mínimos, fsync y publicación atómica. Ante error de cifrado, abortar la transacción. Un sobre huérfano cifrado se conserva bajo control y se reconcilia; no debe habilitar la cuenta.
5. Emitir un recibo no sensible con deployment/schema, cuenta/revisión, ID de auditoría, hashes del sobre y certificado, operador y estado **preparado/no activado**. No confundir creación de archivo con entrega de custodia.

## 3. Custodia y activación

1. Entregar el sobre cifrado al destino aprobado. Debe existir una copia recuperable independiente de la PC administradora; una clave guardada solo con DPAPI de esa PC no cumple el objetivo de rescate desde otra.
2. El responsable verifica huella y descifra el sobre en su entorno protegido; confirma cuenta/servidor, cantidad y hash del sobre. Registrar aceptación verificable sin mostrar códigos ni incluirlos en el informe.
3. Reconciliar si el commit o respuesta anterior se perdió: comparar recibo con cuenta/revisión, hashes de recuperación y auditoría. No volver a crear la cuenta ni regenerar material a ciegas.
4. Con aprobación ligada a ese recibo, la CLI vuelve a verificar estado y custodia y habilita exactamente la cuenta preparada. Si cambió la cuenta, el lote, el servidor o el deployment, detenerse. El runtime no puede crear ni habilitar cuentas iniciales.

En el modelo local se probaron rollback por fallo de cifrado, dos altas concurrentes, ACK incorrecto, cuenta deshabilitada sin login y activación tras ACK simulado. No se acreditó entrega a un responsable real ni permisos Linux/root.

## 4. Verificación obligatoria antes de retirar la autorización anterior

1. Mantener operativo el mecanismo legacy y probar su vigencia antes de depender de él para reversión. No borrar `admin-key.dpapi` ni `authorization.dpapi`; no copiar archivos Dev a producción.
2. Habilitar el método nuevo inicialmente solo para el cliente/operador aprobado, usando HTTPS validado y política real de admisión. Instalar el candidato Windows por separado o mediante el flujo reversible ensayado, conservando r5.
3. Sin login administrativo, probar las lecturas permitidas y el rechazo de escrituras/diagnósticos. Con usuario/contraseña, comprobar sesión válida y permisos en servidor/SQL mediante una prueba autorizada y reversible; no alterar DVR ni intervalos como prueba.
4. Cerrar/reabrir la aplicación y verificar DPAPI, renovación/ACK y revocación. No guardar contraseña. Offline: conservar datos fechados, bloquear escrituras cuando no se pueda verificar autorización.
5. Ejecutar una recuperación controlada de la cuenta inicial antes de exclusividad: usar un código por entrada protegida y establecer contraseña nueva. Deben fallar la contraseña anterior, las sesiones/grants nuevos anteriores y los códigos del lote utilizado. Legacy sigue independiente.
6. **Reponer y entregar un lote nuevo inmediatamente.** El servicio actual invalida todos los códigos restantes al recuperar y carece de la operación de reposición. Esta operación debe implementarse con contraseña reciente y prueba ligada al lote/destinatario, cuenta bloqueada transaccionalmente, cifrado/custodia y auditoría. No declarar la preparación completada mientras falte.
7. Confirmar nuevo login y auto login después de la recuperación. Verificar acceso desde otra PC admitida sin trasladar DPAPI; probar reinicio físico de Windows y comportamiento sin red. Esas pruebas físicas siguen pendientes.
8. Registrar responsables, evidencia y estado del lote vigente. Solo después solicitar una autorización **separada** para retirar legacy. Conservar un procedimiento de rescate que no dependa de una única PC.

## 5. Pérdida de PC, contraseña o material de recuperación

- PC perdida: usar otra instalación admitida y la contraseña; la cuenta pertenece al servidor. Revocar la concesión del equipo perdido; si hay compromiso, tratar también su autorización legacy. No compartir archivos DPAPI.
- Contraseña perdida: código vigente y flujo de recuperación; renovar/custodiar el lote posterior. Recuperar no cambia la clave de cifrado de los DVR ni el monitoreo.
- Sin contraseña ni códigos: rescate por operador autorizado con acceso local/SSH privilegiado a Ubuntu, verificación de identidad y aprobación registrada. La futura CLI debe incrementar revisión, invalidar grants/sesiones y lote anteriores y preparar contraseña/lote nuevos mediante la misma custodia. No hay contraseña maestra, autoalta desde Windows ni recuperación por desinstalar.
- Restauración de una copia antigua: no volver a admitir automáticamente grants/códigos que pudieron revocarse después del backup. Reconciliar con evidencia de revocación externa o invalidar el material administrativo nuevo restaurado y reprovisionar por el rescate aprobado antes de permitir escrituras. No tocar datos de monitoreo para resolver autenticación.

## 6. Reproducción segura de la validación local

Desde el proyecto Windows: `node deployment/linux/auth-production-preparation-20261203/lab/run.cjs`.

Este comando crea y detiene su propio clúster PG18 en un puerto loopback dinámico distinto de 5432, con datos y contraseñas ficticias. No usa SSH, no toca la base del Tauri Dev ni la base operativa. ACL temporal usuario/SYSTEM; solo sobre CMS, sin archivo de códigos en claro. La autenticación `trust` se limita a este fixture desechable y no forma parte del procedimiento productivo. El modelo es una prueba del orden de operaciones, no el instalador definitivo.
