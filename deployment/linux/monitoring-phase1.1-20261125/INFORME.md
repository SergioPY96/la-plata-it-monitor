# Fase 1.1 — Validación del motor y candidato de actualización

Inicio: 25/11/2026; cierre de evidencias: 26/11/2026, horario de Paraguay. Trabajo exclusivamente local y en un Ubuntu emulado aislado. **El despliegue en producción no está aprobado técnicamente con este informe.** No se accedió a Ubuntu operativo, PostgreSQL operativo ni DVR durante esta fase; Windows r4 permanece intacto.

## Alcance y estado

Se resolvieron los seis rechazos de procedencia, se preparó un paquete reproducible con 020 y se ejecutó una restauración cifrada real de una base representativa ficticia. Las pruebas nativas adicionales y sus resultados finales se detallan en la sección de evidencias. Un fallo no se convierte en aprobación por haberse corregido después: se conservan los registros de los intentos fallidos y de las repeticiones.

El candidato es **backend**, no un instalador privilegiado. Continúan pendientes el adaptador del mecanismo existente para 019→020, su rollback integral bajo el guardián y la reconciliación de funcionalidades locales contra el release realmente instalado. No se reemplazó el sistema de seguridad ni se generaron atestaciones operativas ficticias.

## Los seis fallos originales

| Verificación | Causa exacta | Corrección |
|---|---|---|
| alert-cards-provenance | La cadena transitiva terminaba en pins del lector anteriores al frontend actual | Sucesión explícita del cliente, con hashes exactos y predecesores conservados |
| dev-reader-provenance: bytes actuales | Tres fuentes frontend no coincidían con el registro anterior | Nuevo CLIENT-SUCCESSION, sin editar el registro histórico ni el frontend |
| dev-reader-provenance: manipulación | La validación de base ya fallaba antes de alterar un byte | Restaurar una base verificable y exportar el cierre completo de dependencias; repetir las alteraciones y comprobar su rechazo |
| linux-delivery-6517 | El builder validaba toda la procedencia, que no contemplaba las fuentes actuales | Sucesión exacta de runtime, limitada a fuentes revisadas; no aprobación productiva |
| linux-pilot-6518 | El mismo rechazo transitivo impedía generar el paquete | Mismo control aditivo, manteniendo todas las comprobaciones originales |
| native-test-provenance | Fixture de 65 equipos correcta, pero verificación global de fuentes fallaba | Conservar el pin de fixture y validar el árbol completo actual, sin archivos extra ni enlaces |

Registros nuevos en `../phase11-review/`, con SHA-256 fijado externamente en `backend/scripts/verify-phase11-succession.cjs`:

- Cliente: `95b80b551b5de555acac1bd1a3b9bae8ea9bd9c3498c430c0e9067484be6cef9`.
- Runtime r3: `9c7c4d5714e3834426a8c2e1e669eebb88adf8c39d7cd42529941f4e84455c75`.

La sucesión no concede permisos de despliegue, migración ni renovación del guardián. Las pruebas negativas rechazan fuentes alteradas, registros falsificados y archivos extra. El generador de candidatos no actualiza automáticamente los pins del verificador. Las seis pruebas históricas no fueron eliminadas ni modificadas para aprobar.

El registro r2 original se conserva sin alteraciones como `RUNTIME-SUCCESSION-R2.json`, SHA `1ccfabe3f7fb986be172063c07a1172c66bb5f703ee8c5e9982b1b478f444559`, y figura como predecesor verificado de r3. No se reescribieron aprobaciones históricas para ocultar el nuevo cambio.

## Entorno Ubuntu independiente

El usuario confirmó que solo existe el servidor productivo. Para no utilizarlo, se preparó QEMU portable local con Ubuntu 24.04.5 x86_64, Node **24.18.1**, PostgreSQL **16.15** y systemd **255**; véase [ENVIRONMENT.txt](ENVIRONMENT.txt). No se ejecutó un instalador en Windows ni se habilitaron características de hipervisor o servicios del host.

QEMU usa dos CPU emuladas, 3 GiB RAM y overlay propio. Su red está restringida; el único SSH es `127.0.0.1:22442`, con clave ficticia del laboratorio y host key fijada. Las suites se ejecutan además con `PrivateNetwork=yes`, PostgreSQL temporal en loopback/puerto aleatorio y datos exclusivamente ficticios. La preparación descargó paquetes públicos mediante un proxy limitado a repositorios Ubuntu/Node; no abrió acceso a redes corporativas o DVR.

Procedencia: [QEMU oficial](https://www.qemu.org/download/#windows) enlaza el proveedor Windows utilizado; se verificó su SHA-512 publicado en [Weilnetz](https://qemu.weilnetz.de/w64/). Ubuntu se verificó contra [SHA256SUMS de Ubuntu Minimal Noble](https://cloud-images.ubuntu.com/minimal/releases/noble/release/SHA256SUMS); Node contra [SHASUMS256 de 24.18.1](https://nodejs.org/dist/v24.18.1/SHASUMS256.txt). Evidencia local: [LOCAL-LINUX-INPUTS.json](LOCAL-LINUX-INPUTS.json) y `UBUNTU-SETUP.log`.

Es un sistema Linux real emulado, no el hardware de producción: las latencias, CPU y disco no acreditan rendimiento en el LVM operativo ni un ensayo del guardián completo. No se deben extrapolar como SLA.

## Migración 020 y restauración

Se aplicaron 001–019 en un esquema nuevo, con ledger y checksums reales; se sembraron 65 sucursales, 63 DVR, 304 canales, 378.000 checks, incidencias históricas y 63 credenciales ficticias cifradas por el almacén AES-GCM de la aplicación.

La prueba verificó:

- Un lock externo hace fallar 020 con `55P03`; la transacción revierte sin tabla parcial.
- 001–019, inventario, checks, credenciales, incidencias, eventos y agendas conservan sus fingerprints.
- Última lectura válida se elige por `finished_at`, desempate por id, evitando que una importación con id mayor desplace una observación más reciente.
- Índices válidos y uso del índice parcial por token en recuperación de leases. Se añadió el predicado explícito correspondiente en el lookup del runtime.
- `pg_dump` → CMS AES-256 → descifrado en streaming → `pg_restore` a otra base vacía, con fingerprints idénticos, ledger de 20 y descifrado correcto de las 63 credenciales ficticias.
- El scheduler anterior capturado y fijado por SHA puede trabajar sobre 020. **Sus dependencias son módulos actuales; no es una imagen completa del release anterior ni un rollback del guardián.**

El hash agregado de 001–019 permanece `fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce`, igual al registrado en la auditoría previa del despliegue. SHA-256 de 020 pendiente: `11078848606a2fde4dfb681833b424687aa6aa54962505022b6fda69131ea3ec`. Esto compara evidencia guardada, no reemplaza el futuro preflight contra el ledger vivo.

Resultado final: [MIGRATION-020-UBUNTU-FINAL.json](MIGRATION-020-UBUNTU-FINAL.json). Tiempo de 020: **7.302,46 ms** bajo emulación; tamaño de relaciones 155.107.328→155.197.440 bytes, incremento **90.112 bytes** en esta fixture. Backup cifrado **2.075.502 bytes**, SHA-256 `3f09a67824938f947b367a20ad69ee8d2383fb48a1999b38d3e402ba5fee4862`; `restore_verified=true`, 63 credenciales verificadas.

El tamaño no incluye una proyección universal de WAL, temporales o bloat. La creación no concurrente del índice y el backfill toman locks y recorren checks: la instalación requerirá pausa/drenaje controlados, espacio libre y timeouts. Un ensayo de 378.000 filas no garantiza el mismo tiempo para cualquier base productiva.

La repetición ampliada r3 del 26/11 aprobó cinco pruebas, incluyendo cinco incidencias activas, 63 resueltas, dos agendas de grabación, el control global y la igualdad completa de `device_clock_monitoring` restaurada, con sus columnas nuevas. Véase [MIGRATION-020-EXPANDED.json](MIGRATION-020-EXPANDED.json). Migración: **3.348,14 ms**; relaciones 155.156.480→155.238.400 bytes, incremento **81.920 bytes**. CMS AES-256: **2.075.902 bytes**, SHA-256 `b942c8a895346a0afe186831f33592b10c9c4d2df5a6e9a94e8f0f136eca085c`, restauración confirmada y 63 credenciales ficticias descifradas correctamente. La variación de duración respecto del primer ensayo no acredita una mejora productiva: son ejecuciones/cache distintos en emulación.

Fallos del harness conservados: faltaba `--dbname` explícito en pg_restore; luego venció el plazo global del ensayo emulado y después el único INSERT masivo alcanzó su statement timeout. Se corrigió el destino, se acotó la siembra en lotes y se amplió únicamente el plazo total del fixture emulado a 600 s. **No se aumentaron los timeouts operativos, no se alteró el SQL para forzar su aprobación y no se debilitó la verificación de restauración.**

## Autenticación y robustez

Se conserva la implementación de Fase 1: solo un rechazo real establece el cooldown; las omisiones no lo renuevan. Un cambio de revisión de credenciales tiene vínculo independiente. Solo una lectura real verificable modifica `last_valid_*`; un check terminado no equivale a éxito físico.

Las pruebas SQL simulan sucursal 28 sin utilizar su DVR: expiración, omisiones repetidas, rechazo real, éxito autenticado posterior, HTTP 200 sin autenticación, conservación de lectura válida y revisión de credenciales. También prueban dos reclamadores, dos cupos globales, exclusión por DVR, leases vencidos con/sin evidencia, finalización idempotente, desconexión SQL, timeout/rollback/release y rechazo 53300 mediante un rol ficticio limitado. Se mantienen doble confirmación e historial.

No se identificó retrospectivamente qué consumidor causó todos los rechazos SQL operativos anteriores; el ensayo demuestra el comportamiento corregido y su presupuesto, no una causalidad histórica que la evidencia no contiene.

### Hallazgo adicional del ensayo: contador de liberaciones

El ensayo r2 observó adquisiciones mayores que liberaciones mientras el pool real seguía con conexiones disponibles y cero espera. Se reprodujo la causa: `pg-pool.query()` utiliza `client.release()`, pero la instrumentación de callbacks contaba solamente el tercer argumento `release`. La conexión se devolvía realmente; la métrica omitía ese camino.

R3 asigna el mismo wrapper de liberación al cliente y al callback, con una sola contabilización aunque ambos se invoquen. No aumenta conexiones ni cambia los resultados SQL. Se añadieron regresiones con doble invocación y PostgreSQL real: consultas correctas, error 22012, transacción y callback; ocho adquisiciones y ocho liberaciones. El ensayo SQL Windows ampliado aprobó 14 pruebas. R2 queda conservado como candidato anterior, no como entrega final aprobada.

## Paquete preparado

`artifacts/la-plata-linux-phase11-20261125-r3.zip`

- Versión: **6.5.42-monitoring-phase1.1-20261125-r3**; package interno `6.5.42-phase1.1.20261125.3`.
- SHA-256 ZIP: **692c6466af72daa37fdf17830c9e9b4918b4049cc0b5f8acac6aa707ef3fdb9f**.
- SHA-256 manifiesto: **6d69e12c1bf7a3b4c37e1c3902d8d943023793a10a2886a9a2f06c0c6c7c1910**.
- 897 archivos inventariados, más el propio manifiesto; migraciones 001–020.
- Dependencias del lock existente, instalación offline sin scripts; no nuevas dependencias runtime. Sin frontend, Tauri, tests, .env, claves o certificados.
- Se eliminaron wrappers npm `.bin`, innecesarios para ejecutar Node y distintos según OS. Los demás enlaces siguen rechazados. Se corrigió la localización del npm CLI para el tar oficial Linux.
- ZIP determinista, manifiesto exacto y pruebas de alteración/archivos extra/transición inválida. Los paquetes anteriores, incluido r1, permanecen intactos.

`productionDeploymentApproved=false`; el plan solo admite un ledger exacto 019 y devuelve `apply:false`. El formato es un candidato verificable, **no una afirmación de compatibilidad inmediata con el manager instalado**.

El empaquetado nativo Ubuntu r3 aprobó tres pruebas sin omisiones. Su ZIP y manifiesto son **idénticos byte por byte a los de Windows**, con los SHA-256 anteriores; evidencia en [PACKAGE-NATIVE.json](PACKAGE-NATIVE.json) y [PACKAGE-NATIVE-TEST.log](PACKAGE-NATIVE-TEST.log). También se extrajo el ZIP Windows con .NET y se verificaron los 898 miembros (897 inventariados más manifiesto), 4.950.770 bytes descomprimidos e integridad de r3 en [ZIP-INTEGRITY-R3.log](ZIP-INTEGRITY-R3.log). No se sustituyen paquetes anteriores.

## Evidencias de pruebas

Los conteos finales, las omisiones y la carga se registran en los logs y el resumen adjunto. No sumar ejecuciones solapadas como pruebas únicas. Una omisión no es una aprobación. [OMISIONES.md](OMISIONES.md) identifica individualmente las 40 originales y [OMISIONES-ORIGINALES.json](OMISIONES-ORIGINALES.json) conserva el inventario.

La suite completa Windows final tiene **497 aprobadas, cero fallos, 42 omitidas**: las 40 originales más dos ensayos nuevos optativos (migración representativa y carga Linux). El cliente tiene **242 aprobadas, cero fallos, cuatro integraciones navegador/SQL optativas omitidas**; no se ejecutó ni modificó Windows r4 para suplirlas.

La primera integración Ubuntu fue **150 aprobadas, dos fallos** (restauración nueva y su test padre), sin omisiones; se conserva `INTEGRATION-UBUNTU-INITIAL.log`. La repetición corregida de la migración produjo **cinco aprobadas y cero fallos/omisiones**. No se presenta la primera ejecución como completamente aprobada.

La primera suite completa Ubuntu encontró archivos públicos de referencia ausentes en la copia de laboratorio y pruebas con presupuestos muy cortos afectadas por ejecución paralela en emulación. Se completó el cierre de referencias públicas sin copiar perfiles, secretos ni paquetes productivos, y se preparó repetición en serie sin ampliar los timeouts operativos.

La repetición serial reprodujo dos pruebas del recolector que mezclaban límites estructurales con el presupuesto de CPU de 5 ms. Se hicieron deterministas únicamente esos dos casos de estructura/tamaño y equivalencia de clasificación, usando el mismo reloj controlado que ya utilizaba la prueba de clasificación. Se conserva intacta la prueba que adelanta el reloj y exige corte por tiempo, y el benchmark sigue utilizando tiempo real con su umbral original. No cambió `channel-evidence.js` ni se amplió su presupuesto operativo. La ejecución serial incompleta se conserva como fallida/cancelada y no se cuenta como suite aprobada.

Dos fixtures HTTP tenían carreras de 55/35 ms y 120 ms: se verificó el presupuesto compartido Digest disparando su vencimiento en el intercambio autenticado y exigiendo un único timer, y se dio a la clasificación de cabeceras un timeout real de un segundo. La consulta colgada real continúa probándose. Ningún timeout del transporte operativo fue ampliado.

Suite completa Ubuntu r2, tras esas correcciones del harness: **494 aprobadas, cero fallos, 44 omitidas**, en `BACKEND-UBUNTU.log`. La suite Windows r3 completa está en `BACKEND-WINDOWS-R3.log`: **497 aprobadas, cero fallos, 42 omitidas**. No se atribuyen a r3 los resultados de código r2 sin identificar esa diferencia; la validación nativa de la corrección de contador se registra aparte.

R3 aprobó **54 comprobaciones nativas críticas** y **105 pruebas de integración SQL**, estas últimas sin fallos ni omisiones: autenticación, reclamación, incidencias, inventario, lectores, políticas de roles, HTTPS y recuperación. El archivo del lector root-owned/digest-bound aprobó otros **dos casos**. Los conteos se solapan con otras suites; no son un total único.

La primera integración ampliada tuvo cinco fallos conservados en `SUPPLEMENT-UBUNTU-POLICY-FAILED.log`: tres subtests y su padre esperaban incidentes por zona horaria sola, una política retirada previamente; el otro agotaba un presupuesto artificial de 100 ms durante Digest. El fixture ahora exige un desfase local real de dos horas, mantiene la zona discordante al recuperar y verifica que no se abra ningún incidente timezone. Conserva 65 aperturas, doble confirmación, 65 recuperaciones, 260 lecturas y agendas invariantes. El fixture de registro tiene un segundo de margen HTTP y sigue exigiendo timeout del HDD opcional sin impedir el alta. **No se cambiaron las reglas ni timeouts del backend.** La repetición completa aprobó 105/105.

El fixture del lector se rechazó inicialmente por permisos `0644`. Se ajustó a directorio root:lab `0750` y archivo root:lab `0640`, conforme al control existente. Se conserva el fallo en `READER-PROOF-UBUNTU-PERMISSIONS-FAILED.log`; no se relajó `readReaderConfig`.

Revisión individual actualizada: [RESULTADOS.md](RESULTADOS.md) y [VALIDACION.json](VALIDACION.json). **38 de las 40 omisiones originales** tienen ejecución aislada adicional; las dos restantes son fixtures históricos 018→019 con paquetes/atestaciones particulares y no sustituyen la prueba 019→020. No se dieron por aprobadas. El laboratorio Windows específico aprobó ocho casos con PostgreSQL 18, sin instalar SCM ni tocar r4; no se presenta como Ubuntu. Las dos omisiones adicionales de la suite Ubuntu son pruebas PowerShell (ZIP POSIX y parser/Plan de servicios) ejecutadas en la suite Windows, no un requisito para instalar PowerShell en Ubuntu.

Las cuatro omisiones del cliente son integraciones optativas navegador/SQL (cámaras por sucursal, dos variantes del inventario y reemplazo). Las 242 pruebas del cliente permanecen aprobadas; no se ejecutó una ventana Tauri de producción ni se trasladaron sus autorizaciones para suplir esos ensayos.

## Dimensionamiento, retención y condiciones pendientes

### Ensayo r3 con el pool corregido

[NATIVE-LOAD.json](NATIVE-LOAD.json), aproximadamente 482 segundos medidos, PostgreSQL 16.15 real y respuestas DVR simuladas:

| Medida | Resultado |
|---|---:|
| DVR / canales | 63 / 304 |
| Generales de 300 / 900 s | 3 / 60; sin modificaciones |
| Trabajos completados | 176 |
| Duplicados / consultas a DVR reales | 0 / 0 |
| Operaciones lógicas simuladas | 364 |
| Duración mixta p50 / p95 / p99 | 378 / 2.692 / 8.485 ms |
| Retraso desde agenda p50 / p95 / p99 | 24,39 / 55,51 / 58,54 s |
| CPU worker p50 / p95 / p99, porcentaje de un núcleo | 5,53 / 21,63 / 24,90% |
| RSS máximo del worker | 93.634.560 bytes; 89,3 MiB |
| Conexiones máximas del rol, incluyendo guardia ficticia | 4; límite del rol 5 |
| Conexiones máximas de esa base, incluidos los observadores del ensayo | 5 |
| Conexiones adquiridas sin liberar, máximo observado | 2; siempre dentro del pool de 4 |
| Espera en cola del pool, máximo observado | 0 |
| Máximo p95 móvil de adquisición, incluyendo fallos/recuperación | 785,77 ms |
| Almacenamiento de trazas e índices para 176 filas | 122.880 bytes |

Se verificaron propiedades systemd efectivas: CPUQuota 25% de un núcleo, MemoryMax 512 MiB y TasksMax 128. El proceso del worker es independiente del coordinador/PG del ensayo; los números CPU/RSS de la tabla **no son el consumo total de PostgreSQL ni del servidor**. La identidad del driver de laboratorio y el perfil completo del guardián no son una reproducción de la cuenta técnica productiva.

Se detuvo realmente el clúster temporal y se lo recuperó; se programaron 20 s de indisponibilidad. Las muestras acotan el tramo entre lectura SQL válida previa y posterior a 20,38 s (179,93→200,31 s del ensayo). Además se produjo una caída deliberada del worker, una recuperación automática por systemd y un reinicio controlado. Hubo trabajos completados después de ambas recuperaciones, cero duplicados y contabilidad de liberaciones consistente en todas las muestras.

La ventana mezcla arranque frío, dispositivos lentos/desconectados y fallos inducidos. Los percentiles son mixtos, no una medición por modelo ni una promesa de SLA. Los retrasos no autorizan sondeos de 60 s ni confirmaciones de 20 s. El ensayo anterior r2 completó también 176 trabajos, pero su contador de liberaciones era incompleto; se conserva en `NATIVE-LOAD-R2.json`. No atribuir la pequeña variación de tiempos/una operación entre ventanas a una optimización nueva: el cambio corrige contabilidad, no añade ni elimina endpoints ISAPI.

Se repitieron las simulaciones aisladas de cadencias actuales y el dimensionamiento anterior. No se activaron sus escenarios de 60 s o confirmación a 20 s. En operación sana ambos motores mantienen 4.136 inicios modelados/4 h; no se atribuye una mejora ficticia de frecuencia. Ante busy sintético el mayor salto general baja de 1.800 a 912 s mediante reintento de adquisición, sin segunda lectura física adelantada. Una caída SQL sigue generando demoras inevitables.

La política propuesta de trazas y su presupuesto están en [RETENCION.md](RETENCION.md): no se instaló purga ni se eliminó historial. Los comandos de integridad, precondiciones, pausa/drenaje, criterios y rollback están en [DESPLIEGUE-Y-REVERSION.md](DESPLIEGUE-Y-REVERSION.md).

Antes de desplegar faltan: adaptación exacta del manager y atestaciones a 019→020, ensayo integral de rollback con el release anterior y guardián, revisión del diferencial local frente al instalado y autorización posterior del usuario. Cualquier fallo crítico nativo adicional bloquea igualmente la instalación. No corresponde pedir una pausa operativa antes de cerrar esos requisitos.

Detalle de esos bloqueos: [COMPATIBILIDAD-ACTUALIZADOR.md](COMPATIBILIDAD-ACTUALIZADOR.md). Integridad y repetición: [REPRODUCIR.md](REPRODUCIR.md). El SHA-256 del artefacto Windows r4 conservado es `22cfcbb4835f0dbd235bfd2eaf4f582984c7b0eb95e317f0644a3e19ea65e8d3`; no se compiló ni reemplazó ese cliente, su perfil, DPAPI o acceso directo.

## Cierre y archivos

La lista de archivos y hashes está en [SOURCE-CHANGES.json](SOURCE-CHANGES.json). Incluye las correcciones acumuladas de Fase 1, la corrección adicional de contabilidad SQL, la sucesión de procedencia, el empaquetador y las pruebas/harness revisados. No se añadieron dependencias npm de ejecución. Solo se prepara la migración 020; 001–019 permanecen intactas. [TRANSITION-PLAN.json](TRANSITION-PLAN.json) registra hashes de esquema obtenidos del candidato, con `productionQueried=false` y `apply=false`.

Al cerrar, se comprobaron **cero unidades transitorias de pruebas activas, cero clústeres temporales activos y cero procesos Node de pruebas** en el invitado. Se apagó ordenadamente el Ubuntu local; QEMU y su proxy finalizaron. En Windows no quedó PostgreSQL de este ensayo activo y se confirmó nuevamente el SHA de r4. Evidencias: [CLEANUP.txt](CLEANUP.txt), [WINDOWS-CLEANUP.json](WINDOWS-CLEANUP.json), [LAB-POWEROFF.log](LAB-POWEROFF.log) y [LAB-FINAL-STATE.json](LAB-FINAL-STATE.json). Se conservan los directorios de fallos y las imágenes públicas para repetir; no se forzó la eliminación de carpetas bloqueadas.

**Resultado:** correcciones funcionales y candidato r3 validados en desarrollo. Ubuntu operativo, PostgreSQL operativo, DVR, intervalos, incidencias y Windows r4 no fueron modificados; no se realizó push. **No instalar todavía:** falta preparar y ensayar el flujo privilegiado compatible 019→020 y su rollback integral bajo el guardián, junto con la revisión del baseline operativo y del diferencial existente. No debe omitirse ese requisito ni considerarse cubierto por la ejecución aislada del scheduler antiguo.
