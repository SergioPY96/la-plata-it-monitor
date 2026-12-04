# Fase 1: validación completa de restauración y despliegue 019 → 020

Informe generado con evidencia real del 26/11/26, 18:07:56, horario de Paraguay. Las mediciones de la ventana posterior de 24 horas siguen en curso; este documento no las declara finalizadas.

## Resultado aplicado en producción

- Servidor: 10.0.111.140; base exclusiva laplata_monitor_pilot.
- Versión activa: **6.5.42-monitoring-phase1.1**; release **20261126T210558Z-ba71ac20**, revisión 36.
- Backend fuente: 6.5.42-monitoring-phase1.1-20261125-r3. Actualizador: 6.5.42-monitoring-phase1.1-updater-20261126-r7.
- Esquema: **020**, sin modificar 001–019 ni el cuerpo aprobado de 020.
- Inventario actual: 65 sucursales, 63 DVR, 64 equipos, 304 canales y 63 credenciales cifradas.
- Backend y programador activos; HTTPS validado; guardián ok; configuraciones e intervalos iguales a la preparación, excluyendo únicamente la incorporación de 020 en el ledger.
- Los datos anteriores no se sustituyeron por el respaldo: la actualización modificó la base actual de forma aditiva. El actualizador comparó conteos y huella de credenciales antes/después de migrar, durante la pausa controlada.

## Causa y corrección

El límite de 100.000 registros estaba en el comparador, no en pg_restore. También existía una captura completa de resultados limitada a 32 MiB y una comparación contra producción cambiante. Se retiraron esas acumulaciones; no se recortó ni muestreó el historial.

La comparación nueva utiliza un cursor de solo lectura y FETCH de 256 filas. Todas las filas y columnas se procesan por bloques de 64 KiB. El cliente PostgreSQL está limitado a 96 MiB, sin capacidades y con red privada y socket operativo oculto. Las claves permanecen en PostgreSQL; no se generan OFFSET ni parámetros que contengan claves de sesiones.

Se restauró dos veces el mismo respaldo cifrado en un clúster PG16 independiente, sin TCP ni backend. Las huellas completas se compararon entre esas dos restauraciones, nunca con las filas de producción mientras cambian. Se incluyen tablas, columnas, restricciones, índices, funciones, secuencias y objetos grandes. El clúster y los clientes temporales se retiraron después de verificar el resultado.

La prueba real inicial también reveló un plazo de pg_restore de 600 s insuficiente durante construcción de índices. El conjunto ampliado reveló un statement timeout en la comparación única. Se conservaron esos fallos y se reemplazó esa consulta por lotes. Los plazos nuevos están acotados al ensayo aislado; las cuotas del guardián/backend no se ampliaron. El autovacuum se deshabilita solo en el clúster temporal, no en PostgreSQL operativo. fsync no se desactiva.

## Evidencia de laboratorio

- 52 pruebas del actualizador aprobadas en Windows y 52 en Ubuntu, sin fallos ni omisiones.
- Cuatro pruebas del cursor: 1.200.000 filas, 1.230.000.000 bytes, huella exacta, salida incompleta y bloqueo rechazados. Pico de asignaciones Python medido: 147.578 bytes; no equivale al RSS de todos los procesos.
- Cursor PostgreSQL nativo con distintos tamaños de lote y datos con saltos de línea: misma huella. Cliente confinado probado.
- Ensayo protegido: 1.206.741 checks ficticios, 65 sucursales, 63 DVR y 304 canales; actualización, HTTPS, programador, rechazo real del guardián ante alteración y rollback al backend anterior con 020 conservada. Datos e intervalos preservados.
- Se reutilizan las pruebas anteriores del mismo backend inalterado: 497 aprobadas y 42 omitidas, según el informe Fase 1.1. No se presentan como una ejecución nueva ni como omisiones aprobadas.
- El laboratorio local no reproduce el rendimiento exacto del LVM de producción. La restauración real se comprobó además en el servidor, con aislamiento, cuotas y sin pausar el backend.

## Respaldo real y comparación completa

Archivo cifrado conservado en Ubuntu: /var/backups/la-plata-it-monitor-pilot/20261126T195345628Z-44213ffa.dump.cms

SHA-256: **24e8a777d1b99d2208b0150b64f33b588ecd14b3dcc9f2c7433c7a5e1fc4c34e**

Comprobaciones del respaldo: 1.101.005. Referencia: otra restauración independiente del mismo archivo. Huella global de ambas restauraciones: **7df2731bf1b701e8e181d2f48416d587a20aadef1657dfc9b4450bbec6e40012**.

| Tabla | Filas del respaldo | SHA-256 del contenido completo |
|---|---:|---|
| public.admin_authorization_audit | 916 | 05d857761bff4042046fb937eb75436046639930c8828f9d6797ef364f7e03e4 |
| public.admin_authorizations | 2 | 5070e75a41c13accce0ed8e53dc84f359181443471cabdd395c987d8906b45cf |
| public.admin_sessions | 913 | 829463bcc02e1f30ec1fc73cb0ac3c4957783711d85d3c90ce6ed438f527bb33 |
| public.branches | 65 | 361aca4e9b5bafc72848b5cb82782070445ae15b0b27bde81ed301fed7631b6b |
| public.channel_recording_evidence | 12 | dadfedc26dd3539642e17574b0fecfbbc4a99d84c3518a9a8c18ea9e311c4fb3 |
| public.channel_recording_expectations | 0 | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 |
| public.checks | 1.101.005 | def009b6104c110d456dc0a5d61841a5c2648c26a66f3881775f27c1edc7db10 |
| public.device_clock_monitoring | 63 | 91db3b2812aa9ca865c27c803c4044837c39ad2fd442e409cdc6b5c99d672433 |
| public.device_credentials | 63 | aba0a3a8c07631c0ea47ded4df9c0526f3edd72341929198fe9009a8005eebda |
| public.device_manual_isapi_targets | 62 | 4628531d645ea8288fc6e73d945106d57dad8fddcd6b0cbd60b2fe20cc17b788 |
| public.device_monitoring | 64 | d1d2692c5c66a76674822dba4c9696c0c2899875038cfae6d2b08b88b733713a |
| public.device_onboarding | 61 | 3acaa693d92889cd47455fd276791ca2d7c2ec94ced8fdd5f1550d38a50fc552 |
| public.device_recording_monitoring | 3 | 0599881a13f26da8fbbc1080e0f39d20498b17e5319735848cb0f01c88e1bb50 |
| public.device_registrations | 62 | 61d18a084c11d0d9f7a81a1f1f464f92e89dc74a6e48131444ddbedb498c05da |
| public.device_target_audit | 150 | a48fcd646bd5880f8310692bfc4f5fc521d3cb2d97b8cb052f80dc8f670f2961 |
| public.device_target_permissions | 63 | bfd25027013192ef3ce8417a9633a3579647468c61a7d05e02286d95e56f431c |
| public.device_target_requests | 87 | 7c30e028f578893f151a2cea8217a7e2fc360ddee22c6874f98b4ff532bc19aa |
| public.devices | 64 | 830296b27f4defa47bd69b8a32152523949c7d988f68ee03e0d4ddd14cc6869f |
| public.dvr_channels | 304 | 9f6cbfbd9bddb9c6a5289b1b0add9302d3db5f2f88c6f8d9596326aef864dccf |
| public.dvr_hdd_event_evidence | 0 | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 |
| public.incident_device_cursor | 64 | 5c8d1548a9a890f09be4060a5faa2fa84bb254c66b731f11dc7401946ab8ebf3 |
| public.incident_evaluations | 100.134 | 570cc84d0e817b1ab9bc460a1a66231947129275763e5538cde3409bdfc5d5fc |
| public.incident_events | 49.765 | 1c258881b6cac1239b87bc11f2d42c96cea4468bd2bc410aa6f32aaa8fa57dc6 |
| public.incident_recording_cursor | 2 | 58fbfebb6ce3cabf91f6f0ec045d66d1d9aafc7e081a7b6c647e36d00e780273 |
| public.incident_rules_state | 389 | 7ccbd0ad73ca3bf076418a8a110dbd5cd14998259a7ded8c6cc5ea853ea50bfd |
| public.incidents | 275 | 027bcef1e996f3411b4b8e1ff8d3982ae85667c389f3f35a753f096886c85a6f |
| public.monitoring_audit | 339 | e699ba6451289925ffb54137142ff7f397f618e0a906ddefb3e526f610e34652 |
| public.monitoring_control | 1 | 68006576efb4a274a044e7d9ffc661b749925b8283510becef21be518590612f |
| public.notification_incident_scope | 275 | 474ddc091adc09e9a51ed11ce95e9e125b426806cee1dd77d72a6612daae42b4 |
| public.notification_read_audit | 383 | b363f354c80e8b041e27f2190668a4e5c59e4d35c7880b7c6e613cf92a47f4a4 |
| public.notifications | 521 | d9431ee04899973f8643004073f9fd4cd624d2e154de51ba2c2c6d6d984a47a3 |
| public.schema_migrations | 19 | 8549e68baac3731ce20b50898d30a69e2176122e1a72ab1f749838a283ffe7f4 |

Estos conteos corresponden al respaldo previo. La base activa puede tener más lecturas y eventos generados después de su captura. Las credenciales se verificaron como contenido cifrado; no se imprimieron ni se copiaron claves o contraseñas al repositorio.

## Observación posterior de 24 horas

- Inicio: **26/11/26, 18:06:59**.
- Cierre previsto: **27/11/26, 18:06:59**.
- Recopilación automatizada: **sí**, cada 15 minutos, con cierre automático y persistencia del temporizador ante reinicios.
- Temporizador: laplata-phase1-observe-20261126.timer; servicio: laplata-phase1-observe-20261126.service.
- Archivos: /var/lib/la-plata-it-monitor-pilot/observations/phase1-20261126T210659Z. Se conservan para revisión; no se elimina historial.
- Rol de consulta: lp_monitor_pilot_backup, no superusuario, sin permisos de escritura sobre las tablas; transacciones de solo lectura.
- Se recopilan retrasos p50/p95/p99, pendientes, errores, leases vencidos, tokens duplicados, conexiones y evidencia del DVR 28. Los estados de conexiones no visibles para este rol permanecen null; no se inventan ceros.
- El recolector no solicita diagnósticos ni accede a DVR. La primera muestra fue comprobada. Los resultados completos de 24 horas quedan pendientes.

La evidencia de sucursal 28 está en PRODUCTION.json, separando consultas reales, omisiones, respuesta autenticada y última lectura válida. No se interpreta un resultado completed como lectura válida por sí solo.

## Paquete y reversión

ZIP: la-plata-linux-phase11-019-020-20261126-r7.zip

SHA-256: **f71c961249c1670248ea4d2468a2f838a566e913f2dd08a7938c3f5dab6b98c0**

MANIFEST.json: **ab7c1d0f6c361287084778e7866a292ab2be57838f7a2e6d6f4219496a9d7be8**

Árbol del backend: **77fa1ad15155491ece43aa7f520e07d2a1e17208956dd2104ff7b767159fdf94**, idéntico al candidato r3 validado.

Se conservaron el release anterior, paquetes y respaldos. Para revertir el runtime mediante el mismo procedimiento protegido, conservando 020 y los datos:

    sudo /usr/bin/node /var/lib/la-plata-it-monitor-pilot/staging/phase1-batched-20261126-r7/updater.cjs rollback --manifest-sha256=ab7c1d0f6c361287084778e7866a292ab2be57838f7a2e6d6f4219496a9d7be8 --confirm=ROLLBACK_MONITOR_KEEP_020

No ejecutar DROP ni restaurar la base operativa como parte del rollback normal. El recorrido de reversión fue ensayado en laboratorio; no se provocó una falla deliberada en producción. Para retirar únicamente la observación, deshabilitar su propio temporizador, sin tocar el backend.

Windows r4, PostgreSQL de otras aplicaciones, Nginx, SSH y configuraciones de DVR no fueron modificados. No se cambiaron intervalos, no se habilitaron sondeos de 60 s ni confirmaciones rápidas y no se realizó push.

## Comprobaci?n posterior y sucursal 28

Parada controlada: 26/11/26, 18:05:56; servicio iniciado: 26/11/26, 18:06:16. Pausa observada en systemd: **20 segundos**; la salud HTTPS se comprob? despu?s del arranque. PID 2277460, sin reinicios autom?ticos; memoria medida 39.5 MiB, l?mite 512 MiB, CPU 25 % y TasksMax 128. Temporizadores propios activos. PostgreSQL, Nginx y SSH permanecen activos; Soporte IT conserva su estado detenido/deshabilitado.

Sucursal 28: la comprobaci?n autom?tica del 26/11/26, 18:06:53 realiz? **2 solicitudes**, con real_device_query=true, authenticated_response=true y state=verified. last_http_attempt_at y last_valid_observed_at corresponden a esa consulta real. Se conserva la distinci?n entre omisi?n, intento y lectura v?lida; esta evidencia no equivale a afirmar la resoluci?n de todas sus incidencias. No se ejecut? un diagn?stico manual.

La primera muestra del observador confirm? cero tokens duplicados y cero leases actuales vencidos. Son datos iniciales de una ventana en curso, no una conclusi?n de estabilidad de 24 horas. Las conexiones totales iniciales fueron 3; los estados ajenos no visibles siguen sin inventarse.

## Incidencia del ensayo y cierre del laboratorio

El primer ensayo R7 complet? las dos restauraciones, pero sus agendas ficticias vencieron durante la ejecuci?n prolongada y generaron nuevas comprobaciones mientras el harness comparaba datos. La ejecuci?n termin? con automatic_recovery_failed:update_failed;rollback_failed;monitor_must_remain_stopped y dej? ?nicamente el laboratorio detenido. Se preserv? NATIVE-FIRST-FAILURE.json; el wrapper anterior no conserv? una causa interna m?s espec?fica.

Se restaur? solo la base ficticia desde su propio respaldo, se trasladaron sus fechas de pr?xima ejecuci?n a 2027 sin cambiar intervalos ni habilitaci?n y se repiti? el ensayo. Se reutiliz? la comparaci?n completa ya aprobada del mismo respaldo y manifiesto R7, mediante P.evidence; no se fabric? un nuevo recibo ni se omitieron los controles del actualizador. El reintento acredit? arranque, rechazo real por integridad, error deliberado controlled_integrity_fault_after_valid_install y recuperaci?n autom?tica update_failed;previous_runtime_recovered.

Tambi?n pas? el arranque en fr?o del runtime anterior con 020, HTTPS, programador y guardi?n, a las 26/11/26, 18:03:30. La primera consulta durante un arranque previo se hizo antes de terminar las dependencias y no se contabiliz? como prueba aprobada. El cierre final se realiz? limpiamente; no quedan los procesos QEMU del ensayo ni listener 22442. Se conservaron discos y evidencias. El entorno requiere un relanzamiento en fr?o controlado por una limitaci?n WHPX; no se presenta como reinicio f?sico representativo del LVM del servidor.

## Archivos y evidencias

- restore-proof.py: comparaci?n completa por cursor y dos restauraciones independientes.
- updater.cjs / wait.test.cjs: espera acotada compatible con el respaldo real. policy.cjs y operaciones cr?ticas de migraci?n/reversi?n conservadas.
- cursor_test.py, updater.test.cjs y logs: pruebas nuevas y de regresi?n.
- native-retry.cjs y reset-expired-fixture.py: exclusivamente laboratorio; no forman parte del ZIP de producci?n.
- observe.py y start-observation.py: recopilaci?n SQL de 24 horas, con cuotas, permisos m?nimos y cierre autom?tico; primer muestreo nativo probado en laboratorio y producci?n.
- PRODUCTION.json, POSTCHECK.json, NATIVE-VERIFIED.json y native-evidence/: evidencia real, sin secretos; INTEGRITY-FINAL.json verifica 78 evidencias anteriores y Windows r4.
- Paquetes anteriores conservados. No se modificaron sus bytes ni se reemplaz? el sistema de seguridad instalado.
