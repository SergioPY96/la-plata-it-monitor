# Candidato de autenticación persistente: procedimiento protegido

Este directorio corresponde a desarrollo y laboratorio. No autoriza una instalación en producción. El artefacto del ensayo está vinculado al host aislado mediante `SCOPE.json`; sus certificados y cuentas son ficticios. No se debe copiar esa identidad a Ubuntu operativo.

## Preparación para una futura intervención

1. Obtener autorización de instalación y hacer un preflight reciente del host real: release, manifiesto, esquema 020, versiones, guardián, cuotas, red, HTTPS, capacidad, intervalos y estado del respaldo. Detenerse ante cualquier diferencia con la base admitida.
2. Aprovisionar fuera del repositorio la identidad HTTPS del servidor, los certificados de los clientes autorizados, la clave de envoltura y el certificado público del custodio de recuperación. Proteger los archivos y comprobar sus hashes. El panel sin login requiere un cliente previamente admitido por el servidor; no es acceso anónimo desde cualquier PC.
3. Preparar una vinculación al host real y un manifiesto específico. Cualquier cambio de contenido cambia el SHA-256 y requiere su propia evidencia; el recibo de laboratorio no permite sustituir silenciosamente archivos ni aprobar otro paquete.
4. Verificar el respaldo CMS, su SHA-256 y una restauración completa de ese mismo estado en un clúster independiente. Comparar todas las tablas y filas, sin límite de 100.000 ni muestreo. Incluir `monitor_auth` después de 021. Conservar aparte las claves de restauración y envoltura; no basta el dump para recuperar secretos cifrados.
5. Conservar el release, manifiesto, herramientas y configuración anteriores. Mantener Windows r5 y su autorización heredada disponibles durante toda la transición.

## Actualización 020 → 021

El adaptador exige pin externo del manifiesto, contenido exacto, ledger 020 completo y sus checksums, atestaciones y evidencia nativa vinculada al instalador. La migración original 021 no se modifica. Los permisos nuevos son específicos: membresías PostgreSQL 16 con `INHERIT TRUE`, `SET FALSE`, `ADMIN FALSE`, conservando `NOINHERIT` global y sin conceder pertenencia al propietario.

El flujo probado coordina la parada con el guardián, ejecuta la transacción de migración, publica el release y su manifiesto, renueva la autorización operativa mediante el mecanismo existente y comprueba guardián, HTTPS, programador y conservación exacta de intervalos. No duplica el programador. La autenticación usa el pool existente; no abre un pool por solicitud.

Los comandos del artefacto aislado son:

```text
sudo node <candidato>/update.cjs preflight --manifest-sha256=<pin>
sudo node <candidato>/update.cjs apply --manifest-sha256=<pin> --confirm=UPDATE_AUTH_020_021 --native-evidence=<recibo-root-0600>
```

No ejecutar estos comandos contra producción con los archivos o recibos del laboratorio. No generar atestaciones con resultados supuestos.

## Alta inicial de Soporte IT

Con el release atestado, guardián vigente y una consola local/SSH protegida:

```text
sudo node /opt/la-plata-it-monitor-pilot/current/development/auth-release-20261204/backend/provision-cli.cjs status
sudo node /opt/la-plata-it-monitor-pilot/current/development/auth-release-20261204/backend/provision-cli.cjs prepare
```

La cuenta única es `soporte.it`. `prepare` pide dos veces una contraseña sin eco. No acepta contraseñas por argumentos, variables de entorno o pipes. Crea una cuenta deshabilitada y ocho códigos, guarda únicamente sus hashes en PostgreSQL y produce un sobre CMS fuera del repositorio. La escritura y el directorio se sincronizan antes del commit. No imprime códigos ni contraseña.

Entregar exclusivamente el sobre cifrado al custodio autorizado. El custodio comprueba destinatario e integridad y obtiene por un canal aprobado el acuse contenido dentro del sobre; nunca lo pega en chats o informes. La clave privada del custodio no se instala en el backend ni se incluye en el paquete.

```text
sudo node /opt/la-plata-it-monitor-pilot/current/development/auth-release-20261204/backend/provision-cli.cjs activate
```

`activate` pide el acuse sin eco y contrasta los hashes, la revisión de cuenta y los ocho códigos pendientes. Solo entonces habilita la cuenta. No existe un endpoint HTTP de creación de usuarios ni una contraseña predeterminada.

Si se interrumpió la publicación del recibo:

```text
sudo node /opt/la-plata-it-monitor-pilot/current/development/auth-release-20261204/backend/provision-cli.cjs resume
```

`resume` reconcilia el recibo de PostgreSQL con un único sobre cifrado del mismo hash. Puede terminar una publicación `.next` idéntica. Si encuentra discrepancias, archivos parciales ilegibles, múltiples coincidencias o un lock de otro operador, se detiene para revisión; no sobrescribe una discrepancia ni regenera códigos automáticamente. Un lock residual requiere comprobar PID, boot y operación antes de cualquier intervención.

El trabajador PostgreSQL permanece sin acceso al directorio privado. Recibe por stdin únicamente los datos necesarios y por descriptor una atestación de lectura abierta por root. La clave de envoltura no se le entrega. La entrega CMS se escribe mediante un descriptor ya abierto, sin ampliar grupos ni permisos.

## Cliente Windows y recuperación

Proporcionar a cada cliente una identidad propia admitida por Ubuntu y la confianza HTTPS aprobada. La configuración pública identifica servidor y certificado del cliente. No copiar DPAPI de otra PC.

La aplicación puede consultar datos almacenados sin login administrativo. El login de `soporte.it` crea sesiones cortas y una credencial renovable protegida con DPAPI del usuario Windows, ligada a instalación y servidor. La contraseña no se guarda. Restaurar y renovar requieren validación del servidor; una desconexión bloquea escrituras. El renderer no recibe bearer tokens. El cierre de sesión offline deja una revocación pendiente durable y bloquea la administración.

La recuperación consume un código una sola vez, cambia la contraseña e invalida las autorizaciones nuevas correspondientes. La reposición requiere reautenticación, entrega cifrada y acuse de custodia antes de activar los nuevos códigos. Mantener el acceso heredado independiente hasta confirmar login, auto-login, recuperación y custodia real.

Durante la transición, cambiar o recuperar la contraseña nueva no revoca por sí mismo las concesiones administrativas del mecanismo heredado. Si existe sospecha de compromiso de una PC antigua, se debe revocar también su concesión mediante el procedimiento anterior. No presentar la recuperación nueva como revocación universal mientras ambos mecanismos sigan habilitados.

## Reversión

Ante un fallo obligatorio se detiene exclusivamente el candidato y se restaura el runtime anterior con su manifiesto y herramientas. La migración aditiva 021 y sus datos se conservan. No borrar tablas de autenticación, incidencias ni históricos para volver a 020.

```text
sudo node <candidato>/update.cjs rollback --manifest-sha256=<pin> --confirm=ROLLBACK_AUTH_KEEP_021 --native-evidence=<recibo-root-0600>
```

La reversión explícita comprueba la identidad del despliegue para no sobrescribir cambios posteriores. El manejador de fallo de la instalación utiliza la referencia verificada previa. Si no puede acreditar la recuperación, mantiene el backend detenido. Tras una reversión con 021, el instalador de transición 020→021 rechaza una nueva aplicación: debe prepararse un procedimiento compatible con el esquema retenido, sin forzar el ledger ni eliminar datos.

Los ensayos físicos de reinicio de Windows y segunda PC permanecen pendientes por decisión del usuario. No equivalen a cerrar y reabrir Tauri o reiniciar el servicio Ubuntu.

## Coordinación del respaldo y límites del ensayo

Antes de detener el backend, el adaptador pausa el temporizador de respaldo y espera el servicio de respaldo que ya esté trabajando. No lo cancela para liberar su lock. El plazo máximo es de 1.830 segundos. Un respaldo fallido, un lock restante o el vencimiento del plazo bloquean la actualización. Ante ese bloqueo se restaura el temporizador; si tampoco puede restaurarse, el piloto se detiene de forma segura. La misma coordinación se aplica a la reversión explícita.

La comprobación de restauración usa dos restauraciones independientes del mismo archivo cifrado y compara todas las filas mediante cursores por lotes. No se compara el respaldo con una base viva que haya seguido cambiando. Los clústeres temporales no inician el backend y no ejecutan consultas a dispositivos.

Una restauración histórica de la base de autenticación puede reintroducir credenciales renovables o códigos que fueron consumidos después de ese respaldo. Antes de exponer un sistema recuperado de un respaldo antiguo se necesita un procedimiento protegido de invalidación y renovación de las autorizaciones restauradas, incluyendo el mecanismo anterior, y una nueva entrega de recuperación al custodio. Ese procedimiento operativo de recuperación ante desastre no queda acreditado por comparar dos restauraciones offline. No habilitar acceso administrativo recuperado hasta resolverlo y validarlo.

La reversión de código conserva la base actual y no presenta ese retroceso de datos. La prueba de fallo de integridad y la reversión normal tampoco acreditan todos los puntos posibles de un corte de energía durante la publicación del despliegue. Ante una publicación incompleta, detenerse y revisar el estado atestado; no forzar el ledger ni eliminar 021.

El certificado de cliente usado para permitir la consulta sin login debe ser propio de cada instalación admitida. El origen CORS no es una autorización. Los clientes de lectura y Dev no pueden convertir sus permisos en una sesión administrativa ni reutilizar el DPAPI de producción. Las comprobaciones del laboratorio no sustituyen una revisión de los certificados y la configuración CORS reales antes de una futura instalación.
