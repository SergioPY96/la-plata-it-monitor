# ETAPA 6.5.33 — Alertas automáticas de DVR y cámaras por sucursal

**Fecha:** 09/11/2026, America/Asuncion (UTC−03).  
**Proyecto:** `C:\Proyectos\la-plata-it-monitor`.  
**Servidor:** Ubuntu `10.0.111.140`.  
**Release aplicado:** `20261109T152349Z-d298a25e`.  
**Base exclusiva:** `laplata_monitor_pilot`.

## Resultado y acceso

Implementado y desplegado el resumen de alertas automáticas, la lista priorizada con identificación de sucursal/IP/canal, el seguimiento de estados y la actualización periódica. El backend permanece activo, con monitoreo automático, guardián y temporizadores habilitados. Se conservaron las protecciones de arranque de 6.5.32.

**Windows:** `artifacts/LaPlataITMonitor-6533.exe`. Se instaló en el escritorio el acceso directo **La Plata IT Monitor**, apuntando a ese ejecutable. La ventana anterior 6.5.31 estaba abierta y se conservó. Para usar la nueva interfaz, cerrar esa ventana y abrir el acceso directo nuevo.

El cliente definitivo se compiló con Tauri CLI, protocolo de producción y recursos incorporados. Se comprobó en la ventana nativa que `__LA_PLATA_DEV__` es **false, no escribible y no configurable**. La compilación utiliza `--debug --no-bundle`; no se generó un instalador NSIS nuevo. La entrega es el ejecutable autónomo con su acceso directo, validado sobre WebView2 en este Windows.

## Estado real observado

El corte de la validación HTTPS mostró:

| Indicador de incidencias automáticas activas | Cantidad |
|---|---:|
| Sucursales con problemas confirmados | **2** |
| Incidencias activas | **2** |
| DVR con incidencia de conexión | **0** |
| Cámaras con incidencia de señal | **2** |
| DVR con incidencia de HDD | **0** |
| Cámaras con interrupción de grabación confirmada | **0** |

Las dos incidencias identificadas fueron:

| Sucursal | Dispositivo / IP | Cámara | Incidencia | Primera detección registrada |
|---|---|---|---|---|
| **08** | DVR sucursal 08 / `172.168.108.8` | **Canal 04** | Sin señal; incidente **2**, persistente | 09/11/2026 **11:03:30** |
| **26** | DVR sucursal 26 / `172.168.126.8` | **Canal 08** | Sin señal; incidente **3** | 09/11/2026 **12:02:53** |

La sucursal 26 ya formaba parte del inventario y del monitoreo autorizado vigente. Su incidencia se incluye en el resumen global. La clasificación nueva/persistente se deriva del historial y cambia al recibirse nuevas detecciones.

Estas son observaciones fechadas, no estados físicos garantizados indefinidamente. La primera detección indica cuándo el monitor observó la falla; no inventa el instante exacto de su inicio físico.

El valor cero de grabaciones confirmadas con falla **no certifica grabación íntegra**: los DVR 08 y 65 conservan política `unknown` y resultados parcialmente revisados. Esa condición aparece expresamente en el panel.

## Funcionalidad implementada

### Resumen visible al abrir

Se ubicó el resumen antes de la configuración del servidor. Se comprobó que los seis contadores sean visibles en la apertura de la ventana de **960×720**, sin necesidad de buscar las alertas dentro del inventario.

El resumen está disponible en las distintas vistas y consulta datos guardados al restaurarse la autorización de Soporte IT. Incluye:

- Sucursales afectadas e incidencias automáticas activas.
- DVR sin conexión, cámaras sin señal y DVR con HDD en error.
- Cámaras con interrupción confirmada de grabación.
- Fecha de consulta y aviso explícito de datos potencialmente antiguos ante un error.
- Detalle desplegable de grabaciones parciales, políticas y primeras evidencias pendientes de confirmación.

La campana mantiene la bandeja compartida de avisos del sistema existente. El contador rojo de **Alertas** representa incidencias activas; los **Avisos** cuentan notificaciones no leídas. Leer un aviso no reconoce ni resuelve una falla.

### Lista, prioridades e identificación

La pestaña **Alertas** abre inicialmente incidencias activas y permite consultar el historial completo o filtrar por sucursal, dispositivo, problema, origen y estado.

Se incorporaron a la consulta y a la presentación:

- Sucursal, nombre del dispositivo e **IP actual del inventario**.
- Canal/cámara afectado y descripción o título de la falla.
- Prioridad, estado y seguimiento.
- Primera y última detección, recuperación/cierre y duración.
- Historial y notas administrativas conservados.

El orden automático prioriza conexión de DVR/NVR y HDD, seguidos de grabaciones y señal; desempata por sucursal y primera detección. Las incidencias manuales conservan su gravedad e historial originales y siguen siendo consultables.

Las incidencias de HDD se agrupan por DVR. Los identificadores y estados individuales de sus discos permanecen disponibles en **Estado técnico guardado**, dentro del diagnóstico del dispositivo. Un disco lleno no se convierte automáticamente en un disco averiado.

### Estados e historial

Se aprovechan las tablas y eventos persistentes existentes; no se creó una segunda cola de alertas.

| Presentación | Evidencia |
|---|---|
| Nueva | Incidencia abierta tras la confirmación requerida |
| Persistente | La misma incidencia volvió a detectarse |
| Reconocida | Estado administrativo En seguimiento, con evento y nota |
| Recuperada confirmada | Dos comprobaciones automáticas satisfactorias y evento `recovered` |
| Cerrada por administración | Resolución administrativa, diferenciada de recuperación física |

La duración se calcula desde la primera detección disponible hasta la recuperación/cierre, o hasta la consulta si continúa abierta. El historial resuelto es terminal; una nueva falla se registra como un episodio nuevo después de confirmarse.

Se conservaron la restricción contra duplicados, los cursores de evaluación y las transacciones que serializan las comprobaciones por dispositivo. Las notificaciones de apertura, recuperación y cambio administrativo utilizan sus eventos únicos existentes; una repetición de la misma falla no crea otra incidencia ni otro aviso de apertura.

El refresco de la lista conserva una nota y un estado todavía sin guardar, para evitar que la actualización automática interrumpa el reconocimiento de una incidencia.

## Detección y grabaciones

La detección sigue consumiendo los contratos normalizados de los diagnósticos existentes:

- Conexión: fallas de conexión confirmadas, sin interpretar errores de autenticación como DVR apagado.
- Señal: estado explícito sin video por canal.
- HDD: error explícito observado en los discos del DVR.
- Grabación: ausencia confirmada bajo política continua y validación horaria correspondiente.

Se mantienen **dos fallas consecutivas para abrir** y **dos éxitos para recuperar**. Autenticación, TLS, cancelación, respuestas incompatibles, datos desconocidos y reloj no verificable no se convierten en una falla física.

Para grabaciones se presenta por separado:

- Última comprobación y fecha.
- Política continua, por movimiento o desconocida.
- Consulta completa, parcial, antigua, en curso, de otra configuración o no verificable.
- Canales parciales/no verificables y evidencia de segmentos.

La proyección valida fecha, destino y firma de la política, incluyendo las excepciones por canal. No expone XML, respuestas crudas, contraseñas ni campos arbitrarios de los resultados. La consulta está acotada y avisa si se supera el límite de la vista.

Una ausencia bajo movimiento o política desconocida no abre una incidencia de interrupción. Los límites de consultas de los DVR se conservan. El `query_limit` del DVR 08 se muestra como revisión parcial; no se oculta ni se confunde con el antiguo `scan_limit` del guardián.

**Para habilitar alertas de ausencia continua en una cámara concreta**, Soporte IT debe verificar su modalidad real de grabación y configurar esa política y su tolerancia. No se cambió de oficio la política desconocida de los pilotos.

## Actualización automática y tiempos

- Resumen y contador: consulta de datos guardados cada **30 segundos**; reintentos con espera de hasta 120 segundos ante errores.
- Lista de alertas visible: refresco cada **30 segundos**, incluyendo el detalle seleccionado.
- Aplicación oculta: se suspenden sus consultas periódicas y se retoman al volver.
- Ante un error del resumen se conservan los últimos valores con advertencia y contador `?`; no se sustituyen por ceros que aparenten recuperación.

Los 30 segundos corresponden a la lectura de resultados. Se conservaron los intervalos de diagnóstico de **900 segundos** y los de grabaciones de **3.600 segundos** de los DVR 08 y 65. La confirmación depende de dos observaciones, por lo que la interfaz no promete detectar una falla física en 30 segundos.

Cerrar Windows no detiene el monitoreo de Ubuntu. El cliente no consulta directamente los DVR ni ejecuta diagnósticos para actualizar los contadores.

## Validación real de sucursales 08 y 65

Se observaron nuevas ejecuciones del planificador después del despliegue, **sin adelantar vencimientos ni iniciar diagnósticos manuales en esta etapa**:

| Sucursal | Ejecución automática | Check | Finalización local | Resultado |
|---|---|---:|---|---|
| 65 | Diagnóstico ISAPI | **4846** | **12:27:11** | OK, categoría normal |
| 65 | Grabaciones | **4890** | **12:27:16** | Warning, categoría normal; revisión histórica parcial |
| 08 | Diagnóstico ISAPI | **4877** | **12:27:13** | Crítico, categoría normal; falla de señal del canal 04 |
| 08 | Grabaciones | **4845** | **12:27:12** | Warning, `query_limit`; evidencia parcial |

La ejecución y la persistencia de los resultados fueron satisfactorias. Los avisos de componente permanecen visibles y no se consideran errores del planificador.

En Windows real se verificaron IP, canal 04, prioridad, primera y última detección, duración e historial de la sucursal 08. También se comprobaron los registros de grabaciones de ambas sucursales y un pulso real de actualización, sin pulsar Actualizar ni ejecutar Verificar ahora.

Las recuperaciones, HDD averiado y DVR desconectado se validaron con simulaciones aisladas. No se desconectaron equipos reales ni se modificaron sus cámaras para provocar esas fallas.

## Despliegue y conservación de 6.5.32

El despliegue incremental se realizó por SSH:

1. Verificación de integridad del despliegue anterior y del paquete nuevo.
2. Ensayo nativo Ubuntu/Node/PostgreSQL en red y base temporales.
3. Conservación de manifiesto, selector de release y políticas para reversión.
4. Detención controlada del backend y sus temporizadores durante el cambio.
5. Nuevo release, manifiesto y revisión auditada de autorización.
6. Arranque, espera de disponibilidad HTTPS y reanudación de temporizadores.
7. Comprobación de configuraciones, inventario, resultados y respaldos.

La etapa no requiere migraciones: se cotejaron las **16 migraciones y sus checksums**. Se conservaron las habilitaciones y planificaciones vigentes al aplicar la versión.

Se compararon los hashes de las unidades y archivos de protección de 6.5.32. Permanecieron iguales las dependencias, los plazos de arranque, la vigilancia y los límites de CPU, memoria, tareas, swap e I/O. También se cotejaron configuraciones de Nginx, PostgreSQL y SSH y las reglas nftables ajenas a la tabla propia.

Estado final verificado:

| Componente | Estado |
|---|---|
| Backend | active / enabled; `ready=true`, scheduler activo |
| Unidad de red propia | active / enabled |
| Guard.timer | active / enabled |
| Backup.timer | active / enabled |
| Guardián | Comprobación satisfactoria |
| Reinicios inesperados del backend | **0** |
| Configuraciones de otras aplicaciones | Conservadas |
| Esquema e historial previos | Conservados |

Se reinició únicamente el backend del monitor durante esta etapa. La validación del reinicio completo de Ubuntu corresponde a 6.5.32; en 6.5.33 se comprobó que sus archivos de arranque se conservaron.

## Respaldos

Se conservaron los respaldos existentes y se generó y verificó un respaldo cifrado al cierre:

- Archivo: `20261109T153335278Z-445b0b1d.dump.cms`.
- Finalizado: **09/11/2026 12:33:35**, Paraguay.
- Tamaño: **361.795 bytes**.
- Cifrado registrado: **CMS AES-256**.
- SHA-256: `f3133a8b10a459664fbbd1e141fe1f0cd7a2293c925c40a4ee3d9b01e14dba24`.

La verificación espera a que el servicio termine con código 0 y compara el hash con sus metadatos. Se añadió esa espera explícita al procedimiento porque un servicio `Type=exec` puede figurar iniciado mientras el respaldo aún está escribiéndose.

Todos los respaldos anteriores cotejados conservaron sus hashes. No se hizo una nueva restauración en esta etapa ni se copiaron claves privadas al proyecto.

## Pruebas y evidencias

| Grupo | Resultado final |
|---|---|
| Backend completo, PostgreSQL temporal y DVR simulados | **501/501**, cero omitidas |
| Interfaz completa, incluido Edge → Express → PostgreSQL aislado | **161/161**, cero omitidas |
| Ensayo nativo Ubuntu 24 / Node 24 / PostgreSQL 16 | **18/18**, cero omitidas |
| Regresión focalizada de la interfaz final | **11/11** |
| Ventana Tauri real contra Ubuntu | **5/5** |
| API HTTPS de alertas en Ubuntu | **7/7** |

El ensayo nativo utiliza una base independiente, namespace de red privado y cuenta sin capacidades del host. Los secretos y la base operativa son inaccesibles para ese proceso. El puerto 55433 no apareció en la red del host y el ensayo se limpió al terminar.

La validación de Windows incluyó autorización DPAPI restaurada, política de producción inmutable, seis contadores visibles en 960×720, datos de 08, grabaciones parciales, actualización periódica real y diseño compacto a 640 px sin desbordar la página. No se observaron errores JavaScript ni consultas directas del cliente a los DVR.

Las regresiones comprobaron apertura, persistencia, reconocimiento, recuperación, idempotencia, prioridades, políticas por canal, ausencia bajo movimiento, resultados antiguos/futuros/incompletos, revocación, cancelación, rechazo de HTML y conservación de notas sin guardar.

Se ajustaron pruebas históricas a los cambios solicitados: IP visible para administradores, descripciones en varias líneas y grabación encontrada sin validación horaria presentada como evidencia pendiente. Las comprobaciones de ausencia de contraseñas y errores internos se conservan. Los ensayos intermedios y los resultados finales están identificados por separado.

Evidencias principales:

- `evidence/backend-tests.log`, `desktop-tests.log`, `final-ui-tests.tap`.
- `evidence/NATIVE.json` y `native-tests.tap`.
- `evidence/API.json`, `MONITORING-CONTINUITY.json`, `FINAL.json`.
- `evidence/windows-native.json`, `WINDOWS-DEPLOYMENT.json`.
- Capturas: `windows-summary.png`, `windows-branch08.png`, `windows-compact.png`.
- Configuración y control: `APPLIED.json`, `AUTHORIZATION.json`, `PACKAGE.json`, `BACKUP-COMPLETION.json`.

Las pruebas completas del backend y de interfaz se conservaron en registros separados; los ajustes finales de presentación se verificaron con la regresión focalizada y la ventana nativa definitiva.

## Archivos y artefactos

Backend:

- `backend/src/incidents/overview.js`: resumen y proyección segura de verificaciones guardadas.
- `backend/src/incidents/service.js`: IP, prioridad, duración y seguimiento.
- `backend/src/routes/incidents.js`: endpoint protegido `GET /api/incidents/overview`.

Windows:

- `frontend/js/alerts-app.js`: resumen, contador, actualización y estado antiguo.
- `frontend/js/incidents-app.js`: lista/detalle enriquecidos y refresco que conserva notas.
- `frontend/js/inventory-app.js`: integración con la autorización existente.
- `frontend/index.html`, `frontend/css/styles.css`: disposición y presentación.
- Pruebas nuevas de backend/interfaz y actualización de procedencia y exclusiones del paquete.

Artefactos:

| Entrega | Identificación |
|---|---|
| Ubuntu incremental | `deployment/linux/production-6533/package.zip`; **883 archivos** inventariados más MANIFEST |
| SHA-256 Ubuntu ZIP | `8e6e1a273f2d2faf099b8e248185e54578e7566b22418d900dc7523c1f9fde02` |
| Windows | `artifacts/LaPlataITMonitor-6533.exe` |
| SHA-256 Windows | `81b1d5ce6073c167e0eaddfb2aa5cf16d05a96e1236ea2402c8c3641039ea715` |

El paquete Ubuntu contiene el backend y sus dependencias verificadas. Los recursos de interfaz se entregan incorporados en Windows. El paquete incremental requiere la instalación protegida anterior; no es un instalador para un servidor vacío.

## Operación y reversión

Para uso diario, abrir el acceso directo nuevo y revisar los contadores y las fechas. **Ver incidencias activas** abre la lista; reconocer una incidencia utiliza su estado En seguimiento y una nota opcional. Las recuperaciones automáticas permanecen diferenciadas de los cierres administrativos.

Las consultas requieren la autorización vigente de Soporte IT. El cliente restaura la autorización Windows existente; no se rotaron credenciales de DVR, certificados ni la clave administrativa para esta etapa.

Procedimiento de reversión preparado en Ubuntu, tras revisar que no haya despliegues posteriores:

```bash
sudo python3 /home/lpsupp/production-6533-upload/server.py rollback
```

Restaura el release y las políticas anteriores, conserva base, historial y respaldos y vuelve a registrar la autorización. Para volver también a la interfaz anterior, utilizar el ejecutable 6.5.31 conservado. La reversión está preparada; no se ejecutó sobre el despliegue final validado.

El sistema conserva el bloqueo preventivo ante problemas de integridad, seguridad o disponibilidad de datos. Su funcionamiento continuo sigue dependiendo de alimentación, almacenamiento, red/VPN y autorizaciones válidas.
