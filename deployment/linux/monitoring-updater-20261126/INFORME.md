# Actualizador protegido Fase 1.1: 019 → 020

Fecha: **26/11/2026, Paraguay**.

**Decisión técnica: no instalar todavía.** El adaptador está preparado y sus pruebas unitarias, SQL y de restauración ficticia aprobaron. El ensayo integral no pudo superar el arranque del guardián original en la emulación local; por ello no se ha demostrado la reversión con el backend anterior funcionando bajo ese guardián. No se generó un recibo NATIVE-VERIFIED.json ni se realizó un despliegue en producción.

## Cambios preparados

Se reutilizó `production-6542-r5/updater.cjs` y el helper 6.5.32 fijado, sin editar las herramientas históricas ni reemplazar las instaladas. `adapt-existing.cjs` genera el nuevo adaptador y adapta el restaurador mediante sustituciones comprobadas; si cambia su fuente, falla en vez de aplicar una modificación aproximada.

El adaptador exige:

- Baseline exacto, esquema de origen 019 y checksums de **todas** las migraciones 001–019. Solo admite 020, con SHA-256 `11078848606a2fde4dfb681833b424687aa6aa54962505022b6fda69131ea3ec`.
- Hash externo del manifiesto, inventario exacto de archivos, permisos root, ausencia de enlaces y helper histórico inalterado.
- Backend y servicios de protección operativos, integridad de releases/herramientas, agenda conservada, nftables propio y reglas/configuraciones ajenas inalteradas.
- Respaldo CMS nuevo y restauración independiente comprobada. El restaurador toma el dispositivo I/O aprobado; no conserva el supuesto histórico fijo `/dev/block/8:0`.
- Recibo nativo reciente vinculado al paquete, updater, policy y árbol del release, con instalación, HTTPS, programador, guardián activo, rechazo de alteraciones y reversión demostrados. Rechaza recibos antiguos 018→019 o pruebas parciales.

Conserva la transacción con lock_timeout 5 s, statement_timeout 60 s y bloqueo asesor. Solo agrega permisos runtime/backup sobre monitoring_executions. La reversión conserva 020 y publica un manifiesto coherente con el código anterior; no ejecuta DROP ni restaura datos históricos sobre datos nuevos. Si fallan actualización y recuperación, detiene exclusivamente el monitor.

Archivos principales nuevos: `policy.cjs`, `updater.cjs`, `adapt-existing.cjs`, `package.cjs`, `build.cjs`, `restore-proof.py`, `BASELINE.json`, `updater.test.cjs`, los scripts del laboratorio y la documentación de esta carpeta. **No se modificó el backend r3, su migración 020, el actualizador r5 original, frontend ni cliente Windows.**

## Baseline instalado obtenido mediante lectura

El acceso SSH automático sin contraseña fue rechazado. El usuario completó el lanzador interactivo de auditoría, que exportó exclusivamente código listado y verificado por el manifiesto. No leyó secretos, consultó SQL ni contactó DVR; no creó archivos remotos.

| Dato | Resultado |
|---|---|
| Deployment fuente | `20261123T143130Z-82f6dd49`, revisión 35 |
| Etapa | `6.5.42-dev-reader`, perfil 6.5.18 adoptado/boot hardening 6.5.32 |
| Archivos verificados | 943: 891 del release y 52 de herramientas |
| Hash herramientas conservadas | `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0` |
| Hash esquema fuente | `fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce` |
| Hash esquema 001–020 | `a8c18e241347d2d2bd484d58440bb108b003feb5b082472dbf0c2c2ae262b7e0` |
| Exportación gzip SHA-256 | `77f7045234443fc92125d0d93b6033409387a9397fd4466e49c272eace7bf5fc` |

La auditoría actual fue de código, no una consulta del ledger PostgreSQL operativo. El preflight futuro deberá confirmar ese ledger real y cualquier cambio posterior del baseline. No se debe editar el paquete sobre el servidor para aceptar un baseline distinto.

## Paquete nuevo

`artifacts/la-plata-linux-phase11-019-020-20261126-r1.zip`

| Elemento | Identidad |
|---|---|
| Versión del sobre | `6.5.42-monitoring-phase1.1-updater-20261126-r1` |
| Backend sin cambios | `6.5.42-monitoring-phase1.1-20261125-r3` |
| SHA-256 ZIP | `6c59716162913c86a5f872061d394dd76525b66306659ae50259a33bb53a088e` |
| SHA-256 MANIFEST.json | `46466dc1db1b00bd89d47134a70218aa989e4f0f8e22907cec6c29884ca2d310` |
| Hash del árbol release | `77fa1ad15155491ece43aa7f520e07d2a1e17208956dd2104ff7b767159fdf94` |
| Contenido | 897 archivos r3 idénticos + 7 de soporte + manifiesto: 905 entradas |
| Autorización de producción | `productionDeploymentApproved:false` |

El ZIP se verificó y reprodujo byte a byte en Windows y Ubuntu. No contiene .env, claves, certificados, DPAPI, frontend, Tauri ni pruebas. No agrega dependencias npm. Los paquetes anteriores permanecen intactos; r3 conserva SHA-256 `692c6466af72daa37fdf17830c9e9b4918b4049cc0b5f8acac6aa707ef3fdb9f`.

## Pruebas ejecutadas

| Validación nueva | Resultado | Evidencia |
|---|---|---|
| Suite completa backend, Windows Node 22.17.1 | **497 aprobadas, 42 omitidas, 0 fallidas** | BACKEND-WINDOWS.log |
| Actualizador Windows | **48 aprobadas, 0 omitidas/fallidas** | UPDATER-WINDOWS.log |
| Actualizador Ubuntu, Node 24.18.1 | **48 aprobadas, 0 omitidas/fallidas** | updater-unit.log |
| Subconjunto de regresión del motor | 14 aprobadas, 6 omitidas, 0 fallidas; ya incluido en la suite completa | ENGINE-REGRESSION-WINDOWS.log |
| Bloqueo SQL real durante migración | Rechazo sin alterar datos, ledger conserva 019 | evidence/updater-sql-results/LOCK-TIMEOUT.json |
| Migración mediante la función real del adaptador | **019→020, 4.869 s**, permisos correctos, backfill válido para 63 DVR | SQL-AND-PUBLICATION.json |
| Conservación | Iguales fingerprints de 12 tablas originales; 65 sucursales, 63 DVR, 304 canales, 6.300 checks, 63 credenciales ficticias | BEFORE.json / DATA-AFTER.json |
| Reversión de publicación | 891 archivos del backend anterior verificados byte a byte, herramientas intactas y esquema 020 retenido | SQL-AND-PUBLICATION.json |
| Respaldo CMS realmente restaurado | Otro clúster PG16 sin TCP, PrivateNetwork, límites CPU/RAM/I/O; coinciden las **33 tablas completas**, incluido 020 | FIXTURE-CMS-RESTORE.json |
| Arranque/HTTPS/programador protegidos | **No aprobado: guardián bloquea el arranque** | guard-lab.log / NATIVE-BLOCKED.json |
| Fallo controlado y rollback con guardián activo | **No demostrado; no se simuló una aprobación** | NATIVE-BLOCKED.json |

No sumar dos veces las regresiones. Las 42 omisiones del backend corresponden a integraciones condicionadas por entorno/flags; no se declaran aprobadas por la ejecución Windows. El detalle y las ejecuciones nativas anteriores del **mismo r3** constan en `monitoring-phase1.1-20261125/INFORME.md`; no sustituyen el ensayo protegido pendiente de este actualizador.

El respaldo restaurado en esta fase contiene exclusivamente **datos ficticios del laboratorio**. Es un archivo CMS real de 170.409 bytes, SHA-256 `760237880bb2e632c6318c75267cb1de134fd0b33e695c9371892e9c7dbdc4d6`, comprobado contra FIXTURE-CMS-RESTORE.json. No se extrajo ni restauró un respaldo productivo. Las claves ficticias quedaron fuera del proyecto, dentro del invitado; el clúster de restauración fue detenido y eliminado tras verificarlo.

## Bloqueo exacto y medidas de seguridad

Se creó un overlay QEMU independiente del laboratorio anterior: Ubuntu 24.04, Node 24.18.1, PostgreSQL 16.15, 2 CPU virtuales, 3 GiB RAM, ext4 virtual ampliado y nftables real. Se copiaron los archivos exactos del backend y herramientas instaladas, y se aplicaron sus unidades y límites de cgroups. Solo hubo destinos/documentos y secretos ficticios dentro de una red restringida.

1. El primer arranque fue bloqueado correctamente porque la copia de Node conservaba propietario `lab`; se corrigió a root sin cambiar el binario ni el guardián.
2. El siguiente arranque llegó a validar host, integridad, TLS y límites, pero la conexión del controlador de destinos a PostgreSQL venció. Un diagnóstico temporal dentro de la unidad registró `LAB_GUARD_host=ok`, `LAB_GUARD_targets=...timeout expired` y `LAB_GUARD_collect=ok`. Ese diagnóstico se retiró; no formó parte de una aprobación.
3. El mismo login ficticio conecta en **200 ms** fuera de cuota y consume unos **195 ms de CPU** bajo TCG. Con CPU 5 %, la prueba consumió unos 175 ms CPU y terminó por timeout a **3.500 ms**, superando el deadline de conexión de **2.000 ms**. El límite solo entrega unos 100 ms CPU durante esos dos segundos.
4. Cambiar únicamente el período de reparto de 100 ms a 1 s, conservando CPU 5 %, tampoco permitió arrancar. Se restauró el período de 100 ms. Una prueba separada de selección de instrucciones OpenSSL tampoco resolvió el timeout; no se alteró el entorno del backend o guardián para usarla.

**No se aumentaron las cuotas, extendieron timeouts, cambiaron SCRAM por un método más débil ni falsificaron atestaciones.** La prueba no demuestra un fallo de producción: demuestra que este entorno emulado no puede certificar el recorrido protegido dentro de sus deadlines. El disco virtio tampoco reproduce la topología LVM productiva. Sigue pendiente un ensayo aislado con rendimiento nativo/virtualización suficiente y políticas equivalentes.

El ensayo SQL posterior prueba migración y publicación con el servicio **detenido**; no prueba que el backend anterior haya arrancado con 020. Los tests de rollback con operaciones simuladas prueban el control de flujo, no reemplazan esa comprobación integral. Se conservó además el fallo inicial del harness SQL por formato JSON; se corrigió únicamente el harness y se repitió satisfactoriamente, sin modificar la migración ni relajar sus checks.

## Estado final y decisión

- Producción: únicamente exportación SSH de código, sin cambios del monitor, consultas SQL, reinicios, migraciones ni consultas a DVR.
- Windows r4, perfil, DPAPI y acceso directo: intactos. Ejecutable conserva SHA-256 `22cfcbb4835f0dbd235bfd2eaf4f582984c7b0eb95e317f0644a3e19ea65e8d3`.
- Intervalos operativos, incidencias y sus históricos: no modificados. El laboratorio solo utilizó agendas ficticias; las comparaciones SQL conservaron sus valores.
- No push. No sondeos de 60 s ni confirmaciones rápidas activados.
- No se creó NATIVE-VERIFIED.json. El actualizador continúa rechazando una instalación sin las evidencias y protecciones obligatorias.
- Laboratorio apagado: QEMU y proxy terminados, sin listener local 22442; backend y temporizadores ficticios detenidos y su autoarranque deshabilitado. Clúster temporal eliminado, drop-in de diagnóstico retirado y overlay/base/evidencias conservados. Ver LAB-FINAL-STATE.json.

Procedimientos preparados: **INSTALACION-Y-REVERSION.md**, README.md del paquete y ENSAYO.md. Antes de autorizar producción falta superar el arranque completo, HTTPS/programador y la recuperación automática con el guardián activo y el backend anterior sobre 020. La recomendación es **mantener el backend productivo actual** hasta completar esas validaciones.
