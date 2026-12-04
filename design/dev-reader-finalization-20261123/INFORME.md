# Lector Dev independiente — resolución y validación, 23/11/2026

## Resultado

Los seis bloqueos de procedencia quedaron resueltos conservando los verificadores históricos. Tras las pruebas locales y nativas se actualizó Ubuntu mediante las primitivas del actualizador instalado, con respaldo cifrado previo y reversión automática. No se ejecutaron migraciones ni se modificaron los intervalos, DVR o reglas de incidencias.

Release instalada: **`20261123T143130Z-82f6dd49`**, etapa **`6.5.42-dev-reader`**. Es una promoción de alcance exacto de tres archivos, no una reinstalación ni un reemplazo del perfil de seguridad.

## Causa y resolución individual de los seis fallos

| Fallo | Causa confirmada | Resolución |
|---|---|---|
| alert-cards-provenance | El positivo esperaba una revisión visual histórica; el HTML/cliente ya contienen Directorio técnico, pestañas de Dispositivos y lector Dev. | Sucesión explícita y congelada de las tres fuentes actuales, vinculada a la revisión anterior. |
| linux-delivery-6517 | Rechazo transitivo de esas fuentes por el constructor histórico. | El verificador agregado reconoce exclusivamente los bytes de la sucesión revisada. |
| linux-pilot-6518 | Mismo rechazo de procedencia en el constructor protegido. | Misma sucesión exacta, sin excluir archivos ni omitir su comprobación. |
| native-test-provenance | El contrato histórico no reconocía los nuevos archivos visuales. | Se registra la revisión actual y sus dependencias exactas; los pins antiguos permanecen intactos. |
| visual-dev-provenance, positivo | La prueba de la revisión anterior consumía archivos actuales mutables. | Fixture de snapshots de la revisión histórica aprobada. |
| visual-dev-provenance, alteraciones | El baseline de los negativos también mezclaba revisiones. | Los negativos parten de la fixture histórica correcta y siguen rechazando alteraciones. |

Estos seis fallos eran problemas reales de integridad/procedencia de empaquetado y fixtures, no fallos de autenticación ni un motivo para relajar controles. El registro `SOURCE-CHANGES.json` indica explícitamente que su revisión **no autoriza un despliegue backend**. La promoción backend se validó separadamente contra los hashes nativos de sus tres archivos.

Además apareció una prueba inestable del presupuesto de análisis de evidencia: un límite real de 3 ms podía vencer bajo concurrencia de la suite completa. Se fijó el reloj únicamente en la prueba de clasificación y se añadió una prueba separada del vencimiento. No se alteró el presupuesto ni el parser operativo.

## Pruebas

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Suite backend completa | 489 aprobadas, 0 fallos, 39 omitidas por integraciones/entorno opcionales | `backend-full.log` |
| Suite cliente completa | 214 aprobadas, 0 fallos, 4 integraciones opcionales omitidas | `client-full.log` |
| Rust nativo | 6 aprobadas, 0 fallos; advertencia preexistente de LOCK sin uso | `../dev-reader-20261123/native-unit.log` |
| Ubuntu / PostgreSQL 16 aislado | 33 aprobadas, 0 fallos, 0 omitidas | `UBUNTU-PREFLIGHT.json` |
| Alcance, recibos y fallo/reversión del actualizador | 5 aprobadas | `promotion-tests.log` |
| Tauri real con HTTPS ficticio | Lectura, rechazo TLS no confiable, renovación, revocación y bloqueo administrativo aprobados | `../dev-reader-20261123/NATIVE-LAB.json` |
| Tauri real con Ubuntu | Inventario, diagnóstico almacenado, Alertas y conservación de selección; renovación tras vencimiento real | `NATIVE-REAL.json` |
| Segunda apertura de Tauri Dev | Recuperación automática de su DPAPI lector en un proceso nuevo, sin introducir claves; mismas consultas y bloqueos aprobados | `NATIVE-REOPEN.json` |

Las omisiones no se presentan como pruebas aprobadas. El ensayo nativo de esta etapa cubrió el lector y sus rutas protegidas con un clúster temporal PostgreSQL 16, datos y credenciales ficticios; red privada, CPU/RAM/procesos/I/O limitados e inaccesibilidad a configuración y PostgreSQL operativo. El clúster temporal se eliminó. No se consultaron DVR en el ensayo.

Las pruebas de seguridad aisladas rechazan escrituras, diagnósticos y elevación de permisos, conservando la huella de la base ficticia. No se enviaron escrituras de prueba a producción. En Tauri real se comprobó el rechazo local de los cuatro comandos administrativos, las rutas nativas prohibidas y la mutación desde `createInventoryApi`.

## Autorización y aislamiento

- Grant lector nuevo, independiente del token administrativo; backend conserva solamente su hash. Firma HMAC independiente y audiencia de lectura específica.
- Vencimiento del grant: **30/11/2026 11:31:30, Paraguay**. Sesiones de hasta cinco minutos, renovadas automáticamente dentro de su vigencia. Al vencer o revocar el grant se requiere una nueva autorización de lector; no se recupera una sesión administrativa.
- Solo GET de rutas explícitamente permitidas y exclusivamente de información almacenada. La única operación POST propia del lector es la emisión de su sesión; no registra dispositivos ni ejecuta diagnósticos.
- Configuración externa root:grupo técnico, modo **0640**, sin escritura para el servicio; ruta canónica y SHA-256 obligatorio incluido en la configuración ya atestada por el guardián.
- Una alteración del archivo lector sin actualizar su digest aprobado impide el acceso lector. No se sustituyeron el guardián, las atestaciones ni las herramientas instaladas.
- Credencial Windows propia en `%LOCALAPPDATA%\com.laplata.itmonitor.dev\reader\credential.dpapi`, protegida por DPAPI CurrentUser y ACL usuario/SYSTEM. Ningún archivo DPAPI de producción se leyó, copió o reutilizó.
- Transferencia de aprovisionamiento cifrada con RSA-OAEP-SHA256 a una clave efímera protegida por DPAPI. No se mostraron grants, claves de firma ni claves privadas en informes. La clave efímera y el sobre local se retiraron después del aprovisionamiento.
- Durante el aprovisionamiento Windows rechazó una reaplicación innecesaria de ACL por `PrivilegeNotHeldException`. Se verificó la ACL ya restringida y su propietario, evitando pedir privilegios de cambio de propietario. No se amplió ningún permiso.

La revocación/reemisión requiere mantenimiento protegido: detener únicamente el monitor mediante el manager, modificar la entrada lectora bajo root, recalcular su digest en la configuración, reatestarlo mediante la autorización existente y arrancar/verificar. No editar el fichero y omitir el guardián para conseguir acceso. La reversión completa de esta entrega también deshabilita el lector al restaurar el entorno previo.

## Despliegue y producción

Se validaron exactamente estas fuentes contra los hashes del ensayo nativo:

1. `backend/src/app.js`: integra el middleware y el delegado lector conservando la autorización administrativa.
2. `backend/src/security/reader-access.js`: rol, rutas, sesión, vencimiento, revocación y archivo externo protegido.
3. `backend/src/windows-service/environment.js`: par opcional ruta/digest del lector en la configuración externa.

Se conservaron el manifiesto anterior, la release anterior y `backend.env.before` exclusivamente en el directorio root protegido del servidor. El respaldo cifrado previo fue generado por la unidad existente y su SHA-256 coincidió con su metadato. En esta etapa no se restauró producción ni se reescribió historial: la reversión es de código/configuración, sin cambios de esquema.

El backend quedó activo y habilitado, con guardián, unidad de red y temporizador de respaldos activos. El programador continuó activo con los valores previos. `verifyAfter` confirmó configuración SQL, manifiesto, protecciones y HTTPS; el hash del esquema sigue siendo `fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce` y el tooling conserva `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0`.

`FINAL-AUDIT.json` confirmó a las 11:41 Paraguay tres emisiones de sesión y 101 lecturas autorizadas en el journal propio del monitor. Esto incluye la emisión tras la renovación real, sin imprimir sus tokens. El respaldo previo conservado es `20261123T143044718Z-203916e3.dump.cms`, SHA-256 `a97831d5352f3348ddd871e706dea856e99b13ecacf06e11818889e3f9d7198c`.

La lectura real mostró **63 DVR vigentes/habilitados y dos sucursales pendientes**. El diagnóstico de la sucursal 65 y el inventario declararon `network_requests:0`. En la lectura inicial había 33 incidencias activas: es un snapshot, no una cifra fijada ni una modificación de incidencias.

CORS: origen Dev exacto `http://127.0.0.1:1430` aprobado; otro origen `http://127.0.0.1:1431` rechazado con 403. No se amplió CORS en este despliegue. WinHTTP real validó HTTPS al leer Ubuntu; no se desactivó validación de certificado.

El ejecutable productivo conserva SHA-256 `BAC751AF380E9E7DBE7F9F38976C51F6C0EB4AB16633A7857DC899A5F1FFFD03`. Su acceso directo sigue apuntando a `artifacts/LaPlataITMonitor-visual-stage1-r1.exe`. No se abrió una sesión administrativa de producción para esta prueba; se verificaron su conservación, la autorización delegada en pruebas aisladas y el estado operativo del servidor. No se presenta esto como una prueba interactiva de escritura del cliente productivo.

## Uso y reversión

Desde PowerShell local:

```powershell
Set-Location C:\Proyectos\la-plata-it-monitor
npm run desktop:dev
```

El indicador debe mostrar DESARROLLO · SOLO LECTURA y lector autorizado. Inventario DVR, Diagnósticos y Alertas consultan los datos guardados mediante HTTPS. No se necesita copiar una clave administrativa en cada sesión.

Reversión, solamente mediante una acción de mantenimiento explícita en Ubuntu:

```bash
sudo node /var/lib/la-plata-it-monitor-pilot/dev-reader-final-validation-20261123/rollback.cjs ROLLBACK_DEV_READER_20261123
```

El script exige la release recién aplicada, los hashes de la versión anterior, el entorno previo y las protecciones intactas antes de pausar. Recupera código/configuración y atestaciones del mismo manager; comprueba HTTPS, programador y parámetros anteriores. Si la recuperación falla, deja únicamente el monitor detenido. No restaura ni modifica bases de otras aplicaciones.

La simulación de fallo de actualización y fallo de rollback está documentada en `promotion-tests.log`; no se provocó una falla intencional en producción. La actualización real superó sus verificaciones sin activar el rollback.

## Limpieza pendiente

Las dos carpetas antiguas contienen solamente certificado/clave ficticios del laboratorio, ya sin confianza de Windows según la evidencia de limpieza previa:

- `%LOCALAPPDATA%\Temp\laplata-dev-reader-lab-DHkCa2`
- `%LOCALAPPDATA%\Temp\laplata-dev-reader-lab-XfyFnl`

La revisión automática anterior rechazó su eliminación recursiva con «blocked by policy». No se reintentó ni se buscó otro mecanismo para eliminarlas. Se inspeccionaron únicamente metadatos y procesos; no quedaban procesos de esos laboratorios. Permanecen para limpieza manual autorizada. `CLEANUP.json` distingue esta deuda de la clave efímera de la entrega nueva, que sí se retiró de forma acotada.

Capturas: [Inventario real](captures/inventory-real.png), [Diagnósticos guardados](captures/diagnostics-real.png), [Alertas reales](captures/alerts-real.png).

No se modificaron DVR, PostgreSQL de producción, intervalos, reglas de incidencias, ejecutable/acceso directo de producción ni autorizaciones administrativas. No se realizó push.
