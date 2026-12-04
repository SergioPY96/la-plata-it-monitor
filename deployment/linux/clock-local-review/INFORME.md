# Detección de fecha y hora local del DVR

Desplegado el 14/11/2026. Validación final retomada el **16/11/2026, 08:57–08:58, America/Asuncion**.

El backend Ubuntu y el cliente Tauri están actualizados. Los 63 DVR registrados utilizan la política `paraguay-local-clock-15m-v4`. Las comprobaciones horarias continúan cada cinco minutos; fallas y recuperaciones requieren dos lecturas consecutivas concluyentes. No se modificó la configuración de ningún DVR, no hubo migraciones ni cambios de intervalos o autorizaciones de dispositivos.

## Causa y comportamiento final

La implementación anterior permitía incidencias independientes por el offset de zona y usaba un umbral de una hora para el reloj. Un DVR puede tener su reloj local correcto y metadatos de zona incorrectos: convertir esos metadatos como si describieran correctamente su reloj producía desfases ficticios.

Ahora se comparan los componentes de la **fecha y hora local reportada** con la hora del servidor Ubuntu expresada en Paraguay. Una representación explícita UTC se convierte antes de comparar; las representaciones contradictorias quedan No verificable. La zona configurada se muestra por separado, como información, sin abrir incidencias por sí sola.

| Evidencia | Resultado |
| --- | --- |
| Fecha local distinta de la fecha de Paraguay | Alerta crítica después de dos lecturas concluyentes. |
| Misma fecha y diferencia absoluta superior a 15 minutos | Alerta crítica después de dos lecturas concluyentes. |
| Misma fecha y diferencia de hasta 15 minutos | Sin nueva alerta horaria. |
| Zona distinta, con reloj local correcto | Zona informativa; no constituye falla del reloj. |
| Error de comunicación, respuesta contradictoria o referencia NTP inválida | No verificable; no confirma falla ni recuperación. |
| Recuperación de comunicación o reinicio del DVR | Se vuelven a exigir dos lecturas válidas consecutivas. |

La interfaz presenta fecha/hora del DVR, referencia de Paraguay y diferencia en horas/minutos. Una falla confirmada incluye **«Posible afectación de grabaciones por fecha/hora incorrecta»**. No se afirma que existan videos dañados o perdidos a partir del reloj.

Se contempla la precisión de la respuesta y la latencia de red. Una lectura ambigua junto a medianoche o al umbral de 900 segundos queda No verificable hasta obtener evidencia concluyente. Un retraso real inferior a 15 minutos que cruce medianoche puede generar alerta por fecha distinta, conforme al requisito. Los años incorrectos se comparan conservando su reloj visible, sin introducir artificialmente reglas históricas de horario de verano.

La investigación y los riesgos anteriores a la publicación se conservan en [RIESGOS.md](RIESGOS.md). Ese documento y las aprobaciones de origen son evidencia histórica; el estado posterior al despliegue está en este informe y sus recibos.

## Evidencia final de Ubuntu

Comprobación mediante SSH autorizado y consultas PostgreSQL explícitamente de solo lectura, exclusivamente contra `laplata_monitor_pilot`. La revisión final no inició diagnósticos adicionales: observó los resultados del programador existente.

| Control | Resultado |
| --- | --- |
| Versión / revisión | `6.5.42-clock-local-15m`, revisión 26. |
| Release | `20261114T134106Z-75815080`. |
| Release anterior conservado | `20261114T121854Z-1b50cf1a`. |
| Backend | Activo y habilitado; inicio 14/11/2026 10:41:34 Paraguay; `NRestarts=0`, `ExecMainStatus=0`. |
| HTTPS | Cadena e identidad verificadas, sin excepciones TLS. |
| PostgreSQL / esquema | Accesible; esquema 019 conservado; cero migraciones aplicadas en este cambio. |
| NTP Ubuntu | `NTP=yes`, `NTPSynchronized=yes`. |
| Guardián | Última ejecución satisfactoria; temporizador activo y habilitado. Su servicio queda inactivo entre ejecuciones, como corresponde. |
| Red y respaldos | Unidades exclusivas activas/habilitadas; controles y atestaciones sin cambios. |
| Inventario | 63 DVR, 65 sucursales; pendientes 46 y 55. No se registraron equipos. |
| Intervalos generales | 3 DVR a 300 s y 60 a 900 s, sin modificaciones. |
| Intervalo horario | 300 s para los 63 DVR. Grabaciones y otros monitores sin cambios. |
| Resultado horario actual | 63 verificables, con dos lecturas normales; cero incidencias activas de reloj/zona. |

Las **12 incidencias antiguas exclusivamente de zona horaria** pasaron al historial con dos lecturas reales verificables, mediante `status_changed` y una nota de cambio de criterio. No se registró una falsa corrección del DVR. La sucursal 52, inicialmente No verificable por timeout, conservó su incidencia hasta recuperar lecturas válidas: se retiró el 14/11/2026 a las 11:37:47 de Paraguay. Las otras once se retiraron entre 10:46 y 10:50. Los identificadores, fechas y comprobaciones fuente están en [RECUPERACIONES.json](RECUPERACIONES.json); no hay duplicados de esta transición en esos doce registros.

La ausencia actual de incidencias horarias no significa ausencia de otros problemas: Tauri mostró 26 incidencias de cámaras sin señal, conservadas por sus reglas independientes.

La revalidación completa del mecanismo existente comprobó integridad del release, unidades, HTTPS, configuración de monitoreo, permisos/políticas protegidas, nftables propio y ajeno, y checksum del respaldo previo. No se reemplazó el manager ni se desactivó el guardián. Evidencia: [APPLIED.json](APPLIED.json), [FINAL.json](FINAL.json), [RECUPERACIONES.json](RECUPERACIONES.json).

## Pruebas y Windows

| Validación | Resultado |
| --- | --- |
| Suite backend completa | 418 aprobadas, 0 fallidas; 37 condicionales omitidas en la ejecución general. |
| Suite escritorio completa | 188 aprobadas, 0 fallidas; 4 condicionales omitidas. |
| Ubuntu / Node.js 24 / PostgreSQL 16 aislados | 104 aprobadas, 0 fallidas y 0 omitidas, sobre los hashes exactos publicados. Clúster temporal eliminado. |
| Política horaria focalizada | 21 aprobadas; variantes XML/JSON, zona incorrecta/reloj correcto, fecha/año erróneos, umbral, medianoche, desconexión y doble confirmación. |
| Integración PostgreSQL local | 13 aprobadas; conserva historial, confirmaciones y retiro controlado de incidencias antiguas. |
| Presentación horaria | 9 aprobadas, incluyendo año incorrecto y diferencias legibles. |
| Reevaluación aislada de 126 lecturas reales guardadas | 62 DVR verificables y uno No verificable; sin fallas ficticias de reloj o zona. No generó consultas al DVR. |
| Tauri nativo contra Ubuntu | Aprobado antes y después del despliegue, y repetido el 16/11/2026. HTTPS real, autorización recuperada sin login, 65 sucursales/63 DVR, política horaria y fechas coherentes. |
| Tráfico iniciado por la prueba de interfaz | Cero escrituras de inventario, cero diagnósticos y cero conexiones directas a DVR; sin errores JavaScript. Se reutilizó la sesión administrativa existente. |

Las suites completas y las pruebas nativas corresponden al código publicado el 14/11. Al retomar el 16/11 no se modificó código funcional: se repitieron **23 pruebas críticas, todas aprobadas**, además de la prueba real Tauri, HTTPS y los controles de Ubuntu. Registro: `resume-critical-tests.log`. El ajuste del generador se evaluó con escrituras interceptadas en memoria y reprodujo exactamente los cuatro artefactos publicados, sin sobrescribirlos.

La suite backend en paralelo mostró inicialmente una prueba HTTP sensible al tiempo de 500 ms (`discovery-streaming.test.js`) bajo carga. Se comprobó aislada y la suite completa pasó con `--test-concurrency=1`. No se cambió el transporte ni se relajó la prueba para ocultarlo. Un preflight inicial también rechazó el conteo de archivos del candidato: se corrigió a exactamente dos archivos distintos y se añadió regresión; aquel rechazo ocurrió antes de detener o modificar producción.

Las condiciones erróneas se provocaron únicamente en simulaciones. No se alteró la fecha de un DVR real para producir una alarma. Las lecturas naturales posteriores demostraron continuidad, confirmación y retiro de incidencias antiguas. Esto no garantiza interpretar cualquier firmware futuro: formatos ambiguos permanecen No verificable.

El acceso directo Windows apunta a `artifacts/LaPlataITMonitor-clock-local-r1.exe`; el cliente anterior y su acceso directo se conservaron. La prueba real final está en [WINDOWS-LIVE.json](WINDOWS-LIVE.json); la del 14/11 está en `WINDOWS-LIVE-20261114.json`. Captura: [windows-clock-policy.png](windows-clock-policy.png).

Los perfiles temporales de WebView y directorios de pruebas retenidos no se eliminaron forzosamente. La comprobación final no encontró procesos asociados al perfil del ensayo final ni al clúster PostgreSQL local de esa prueba. No quedaron clústeres nativos `clock-local-native-*` ni bloqueo de despliegue. Las instancias normales del cliente y PostgreSQL operativo se preservaron.

## Archivos y artefactos

Cambios funcionales: `backend/src/diagnostics/clock.js`, `backend/src/diagnostics/clock-store.js`, `frontend/js/clock-presentation.js` y el texto horario de `frontend/index.html`. Pruebas: `backend/test/clock.test.js`, `clock-local-policy.test.js`, `clock.integration.test.js`, `clock-local-promotion.test.js`, `dvr-inventory-provenance.test.js` y `desktop/test/clock.test.js`.

La procedencia se registró mediante `verify-clock-local-revision.cjs`, delegación estricta en `verify-dvr-administration-revision.cjs`, snapshots previos y `SOURCE-CHANGES.json`. Los hashes anteriores y las aprobaciones históricas se conservaron. El cliente se construyó desde el frontend aprobado, excluyendo el borrador independiente de intervalos globales. El generador de promoción ahora usa directamente el directorio `clock-local-validation-r2`; no se regeneró ni sobrescribió el artefacto publicado.

| Artefacto | SHA-256 |
| --- | --- |
| `promotion.json.gz` (actualización acotada del backend) | `337e34a035a4bcdb9e217c9cefdec9e864106604878039f7e892cedfb1ba8298` |
| `artifacts/LaPlataITMonitor-clock-local-r1.exe` | `d84f0e5ae717607176f8ed6047d40f780c1cec8348c9880881c1d4f946a3271a` |
| `artifacts/LaPlataITMonitor-clock-local-r1-setup.exe` | `f2d98b3622b989835af2948a8ff69d7f13c252620a2367354a6dde57a56fd09d` |

No se regeneraron paquetes anteriores, no se copiaron secretos al repositorio y no hubo push. El paquete de promoción ya fue aplicado: no debe volver a ejecutarse sobre una base distinta de la aprobada.

## Respaldo y reversión

Respaldo cifrado previo conservado en Ubuntu:

```text
/var/backups/la-plata-it-monitor-pilot/20261114T134058843Z-acf4486c.dump.cms
SHA-256: 9c91cf79dc59df03756474b4e5a63504d303d49d4c35a43f5f8bd06806e4638f
```

Su integridad se verificó antes de publicar y nuevamente el 16/11. No se necesitó restaurar ni sobrescribir una base para este cambio de código. Las pruebas nativas usaron PostgreSQL independiente; no se presenta el checksum como una nueva prueba de restauración del respaldo operativo.

Ante una regresión atribuible a esta versión, la reversión preparada se ejecuta **solo con autorización administrativa**, desde Ubuntu:

```bash
sudo node -e 'require("/var/lib/la-plata-it-monitor-pilot/clock-local-validation-r2/promote.cjs").rollback("ROLLBACK_LOCAL_CLOCK_POLICY_15M").then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error("Reversion no completada; revisar el estado del piloto");process.exitCode=1})'
```

La reversión verifica baseline, integridad y protecciones; pausa únicamente el monitor, repone el código previo y revalida salud/HTTPS, sin eliminar esquema ni historial. Si la base o configuración cambiaron desde la captura, se detiene y requiere evaluación. El rollback devuelve también el criterio horario anterior, por lo que debe evaluarse su impacto. No se ejecutó rollback en producción ni una restauración destructiva para probarlo.

En Windows se puede recuperar el acceso directo guardado en `La Plata IT Monitor.previous.lnk`, que apunta al cliente `LaPlataITMonitor-dvr-administration-r2.exe`, conservado. Las incidencias retiradas por cambio de criterio permanecen en el historial; no se revierten ni borran esos hechos.

Comprobaciones de consulta disponibles:

```bash
systemctl is-active la-plata-it-monitor-pilot.service
systemctl is-enabled la-plata-it-monitor-pilot.service
systemctl status la-plata-it-monitor-pilot-guard.timer --no-pager
timedatectl show -p NTP -p NTPSynchronized
```

Para repetir pruebas locales sin consultar equipos reales:

```powershell
node --test --test-concurrency=1 backend/test/*.test.js
npm --prefix desktop test
node deployment/linux/clock-local-review/windows-live.cjs
```

La última prueba requiere Windows, el cliente compilado, confianza de CA y autorización administrativa previamente vigente; abre un perfil efímero y consulta el backend real sin iniciar diagnósticos. Las integraciones PostgreSQL se ejecutan mediante el harness aislado, no apuntando los tests al servidor operativo.

## Estado final y límites

Implementación publicada y comprobada en ambos componentes. El backend continúa monitoreando sin depender de Windows. No hay acciones pendientes para habilitar esta política en los DVR actualmente registrados. Deben mantenerse NTP, renovación de certificados, permisos y copias; un reloj no interpretable o una comunicación fallida seguirá mostrándose No verificable. Corregir físicamente un reloj o su zona sigue siendo una tarea externa: **La Plata IT Monitor solo supervisa y notifica**.
