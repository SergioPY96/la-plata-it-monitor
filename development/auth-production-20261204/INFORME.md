# Autenticación administrativa — candidato de laboratorio

04/12/2026, Paraguay. **Sin contacto con Ubuntu operativo, sin despliegue, sin cambios en Windows de producción, autorizaciones reales, DVR o monitoreo.**

## Dictamen

Se implementó un candidato de composición del backend real con el núcleo nuevo, el mecanismo anterior y el lector independiente. Se implementaron el alta inicial en dos fases, la reposición cifrada de códigos, la migración candidata 021 y ACL explícitas. Las fuentes están en esta carpeta; no se montaron en el servidor habitual ni se habilitó el método nuevo en la compilación Windows instalada.

**La integración productiva completa sigue pendiente.** La composición se puede ensayar sin simuladores de autorización integrados en su código, pero falta enlazarla con el entrypoint, el controlador y la política de actualización/atestaciones del perfil Linux, además del adaptador nativo Windows de release. No se declara un instalador aprobado ni una reversión bajo guardián activo a partir de pruebas con callbacks de laboratorio.

## Cambios implementados

| Componente | Resultado |
|---|---|
| `backend/application.js` | Composición explícita del `createApp` real: sesiones nuevas, respaldo legacy, lector independiente, consultas almacenadas y comprobación crítica de contraseña. No sobrescribe dotenv ni incluye credenciales, datos ficticios o admisión loopback predeterminada. Expone el mismo programador para el futuro entrypoint, sin iniciarlo en los ensayos. |
| `backend/service.js`, `router.js` | Servicio y rutas candidatos independientes de las versiones históricas. Alta de usuarios por HTTP inexistente. Reposición exige sesión administrativa, contraseña reciente y prueba de un uso ligada a operación/fase. |
| `backend/permissions.js` | El contexto exclusivamente lector rechaza toda escritura incluso si recibe un bearer administrativo de otro contexto. Consultas restringidas a la lista existente de GET de información guardada. |
| `backend/admission.js` | Alternativa de admisión por certificado cliente TLS validado y huella autorizada/no revocada. Identidad del cliente no equivale a permisos administrativos. Hace falta aprovisionamiento nativo y política definitiva antes de usarla fuera del laboratorio. |
| `backend/provision.js` | Única cuenta inicial deshabilitada, serialización transaccional, entrega CMS y activación después de comprobar el recibo y un desafío que solo se conoce al descifrar el sobre. No es una CLI root/TTY aprobada ni permite administrar usuarios. |
| `backend/cms-delivery.js` | Cifrado Linux mediante OpenSSL fijo y certificado público validado. Códigos por stdin; certificado público por descriptor regular; nunca claves privadas o códigos en archivos de texto, argumentos o variables de entorno. |
| `sql/021_persistent_support_auth.sql` | Esquema nuevo, funciones de destinos con actor mixto, cuenta única, lotes pendientes e integridad. No se añadió a `database/migrations`, evitando su aplicación accidental por el migrador normal. |
| `backend/migration.js` | Rechazo si no coinciden los veinte nombres/checksums de origen, la base esperada y los hashes de SQL/política suministrados por el actualizador. Transacción, advisory lock y timeouts. Exige verificación de atestaciones externa; su callback de ensayo no acredita al guardián real. |
| `backend/roles.js` | ACL explícitas: runtime sin alta/activación, lector sin tablas secretas, bootstrap sin inventario, backup de auth y propietario NOLOGIN para funciones nuevas. No crea contraseñas ni roles de otras aplicaciones. |
| `test/backup.mjs` | Backup CMS por streaming, restauración en otra base del mismo clúster aislado y comparación completa del snapshot exportado. Cursores de 50 filas, sin muestreo, con secuencias. |

Las veinte migraciones originales, el código de monitoreo y el mecanismo legacy no se editaron. Los cambios nuevos quedan fuera del backend instalado. No se aumentaron pools o límites operativos ni se activaron workers.

## Códigos y recuperación

1. Preparar ocho códigos aleatorios y un desafío de custodia. Solo el sobre cifrado contiene los valores originales.
2. Guardar hashes en un lote pendiente ligado a cuenta, revisión y concesión. Los códigos anteriores siguen siendo los utilizables.
3. Confirmar descifrado/entrega con el desafío, huellas coincidentes y una segunda prueba de contraseña ligada a la activación.
4. En una sola transacción retirar los códigos anteriores y activar los ocho nuevos. Una colisión con un hash ya utilizado aborta; no se usa UPSERT ni se borran códigos consumidos.
5. Recuperar contraseña consume el lote vigente, revoca concesiones y sesiones nuevas e invalida entregas pendientes. El nuevo login permite reponer y custodiar otro lote. No se revocan automáticamente concesiones legacy.

El desafío demuestra acceso al sobre; **no demuestra custodia externa física**. Hace falta responsable/destino aprobado y recibo real. No dejar los únicos códigos o la única clave de descifrado en la misma PC administradora.

Los lotes pendientes caducan a las 24 horas y se rechaza su activación vencida. Preparar otro lote o recuperar limpia su material pendiente. Queda por integrar mantenimiento periódico para limpiar material cifrado vencido aun cuando no haya nuevas operaciones de autenticación; no se afirma eliminación automática exacta a las 24 horas.

## Pruebas y alcance

Resultados finales en `RESULTADOS.json`; logs por plataforma y recibos `LAB-RESULT.json`, `LINUX-RESULT.json`, `RESTORE.json` y `LINUX-RESTORE.json`.

**Versión final del candidato:** 15 pruebas nuevas aprobadas en Windows/PostgreSQL 18 y 16 en Ubuntu/PostgreSQL 16, cero fallidas y cero omitidas. La diferencia es la prueba del adaptador CMS exclusivo de Linux. Ambas cuentan su prueba contenedora. Se verificó el desafío de descifrado de custodia en esta versión final. Los dos clústeres temporales quedaron detenidos, sus claves privadas de ensayo fueron retiradas y el huésped QEMU fue apagado.

- Suites completas nuevamente ejecutadas: **541 backend aprobadas, 0 fallidas, 42 omitidas; 299 cliente aprobadas, 0 fallidas, 4 omitidas**. Las omisiones corresponden a integraciones optativas, no validan el instalador nuevo. Se conserva el detalle TAP de cada omisión en ambos logs.
- Pruebas Rust del cliente habitual: **6 aprobadas, 0 fallidas**; incluyen aislamiento Dev/producción y DPAPI de datos ficticios. No equivalen a un release del método nuevo ni a un reinicio físico Windows.
- Compilación Rust con feature `auth-lab`: **7 aprobadas, 0 fallidas**, con seis casos compartidos con la compilación anterior. No se suman como trece casos independientes.
- Suite nueva en PostgreSQL real: migración exacta/rechazos, alta inicial, custodia, códigos retirados, concurrencia, fallo de cifrado, roles, destinos SQL reales, revocación, HTTPS, lector, legacy, persistencia/refresh/logout y restauración completa.
- Windows: Node 22.17.1/PostgreSQL 18.3, DPAPI real de perfil ficticio `lab-*`; no se copió ni leyó el DPAPI productivo.
- Linux: Ubuntu 24.04, Node 24.18.1 y PostgreSQL 16.15 en QEMU con disco hijo, red restringida y único SSH anfitrión `127.0.0.1:22442`. Clúster SQL nuevo; nunca una base operativa. DPAPI no existe en Linux: allí se prueba solo el contrato con bóveda de memoria, sin presentarlo como prueba de Windows.
- Las lecturas técnicas usan los servicios reales y transportes que fallan/contabilizan si se intenta consultar un dispositivo. No se ejecuta el programador en este ensayo.
- Se verifica admisión nueva con certificado cliente real en HTTPS; el respaldo legacy conserva acceso sin exigirle el nuevo certificado. En el fixture TLS `requestCert=true` y `rejectUnauthorized=false` permiten esa transición; **las rutas nuevas exigen `socket.authorized=true` y pin coincidente**. El cliente valida siempre el certificado del servidor.
- La restauración compara todas las tablas/filas/secuencias del fixture. El volumen y RSS quedan en los recibos: **no son una prueba de carga con historial productivo ni de recursos efectivos bajo cgroups**. `--no-owner --no-acl` obliga a reaplicar y verificar roles/ACL al restaurar.

## Fallos encontrados y corregidos

1. `42501 permission denied for table sessions` con el propietario NOLOGIN. `FOR SHARE` requiere permiso UPDATE. Se concedieron únicamente columnas de accounts/grants/sessions al propietario protegido, no al lector, y se conservó el bloqueo. Se agregó prueba real de destino/revocación y de propietario no superusuario.
2. Linux `CMS_FAILED`: el descriptor de pipe/socket de Node no se puede reabrir como archivo de certificado mediante `/dev/fd`. Se cambió a un descriptor regular con **certificado público**; los códigos siguen exclusivamente en memoria/stdin. No se desactivó cifrado ni se escribió un archivo de códigos.
3. `ERR_MODULE_NOT_FOUND` en un ensayo Linux al agregar la prueba del cliente persistente: faltaba ese archivo en la lista explícita de transferencia. Se corrigió la lista y se verificó su SHA-256 antes de repetir. No se omitió la prueba.

Se conservan `ACL-FAILURE.*`, `LINUX-CMS-FAILURE.*` y `LINUX-TRANSFER-FAILURE.log`. Los recibos finales deben corresponder a las fuentes selladas después de esas correcciones.

## Bloqueos restantes para producción

1. **Windows de release:** trasladar el protocolo completo a IPC/DPAPI nativo o a recursos empaquetados verificables. El cliente normal aún registra el mecanismo anterior; no activar `auth-lab` en producción ni distribuir el host con rutas/env del workspace.
2. **Perfil protegido:** integrar el entrypoint, los pools mínimos, el controlador de destinos y el actualizador exacto 020→021; ligar todas las ACL a su manifiesto y verificar hashes/atestaciones reales. La migración candidata por sí sola no autoriza esa transición en el manager instalado.
3. **Guardián y reversión integral:** ensayo con unidad, cgroups, nftables, secretos de prueba, guardián activo, reinicio y fallo controlado. La compatibilidad básica del backend anterior con esquema retenido y el rechazo del callback no sustituyen el rollback protegido.
4. **Operador inicial:** CLI protegida root/TTY y permisos locales, invocando el módulo de aprovisionamiento con verificación real del perfil. No usar el callback vacío del test como autorización.
5. **Admisión/custodia:** definir y aprovisionar identidad mínima del cliente lector, certificado de destinatario CMS y custodia externa. No copiar identidad o credenciales Dev a producción.
6. **Recursos y DR:** validar simultáneamente scrypt, monitoreo representativo, suma de pools, historial real y restauración con roles/claves; reconciliar revocaciones posteriores al backup antes de habilitar escrituras. Automatizar limpieza acotada de lotes vencidos.
7. **Aceptación Windows:** release en Tauri real, sesión recuperada al reabrir, pérdida de conexión, recuperación/reposición, posterior reinicio físico y segunda PC cuando estén disponibles. Antes de retirar legacy, demostrar todas las vías de recuperación.

El paquete de esta entrega es **de fuentes de laboratorio**, no un ZIP instalable aprobado. SHA-256 y procedencia en `CANDIDATE-PACKAGE.json` y `DELIVERY.json`. Conservar la autorización anterior, los intervalos y Windows r5 hasta una autorización posterior basada en el ensayo completo.
