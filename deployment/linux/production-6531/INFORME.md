# Etapa 6.5.31 — Grabaciones y almacenamiento DVR

Implementado en Windows y Ubuntu el **06/11/2026**, horario de Paraguay (`America/Asuncion`). Instancia existente `10.0.111.140`, base exclusiva `laplata_monitor_pilot`. La aplicación se conecta por HTTPS y los DVR por los destinos y VPN previamente autorizados.

## Resultado real

| DVR | Señal observada | HDD | Grabaciones automáticas |
|---|---|---|---|
| Sucursal 08, id 6, DS-7108HGHI-K1 | Canales 01, 03, 04 y 05 con señal; **02 sin señal**; 06–08 sin verificar | Normal | Segmentos encontrados y última disponible confirmada en los 8 canales; 7 con evidencia reciente. Último segmento del canal 02 terminado a las **16:22:58** |
| Sucursal 65, id 1, DS-7104HGHI-M1/T | Cuatro canales con señal | Normal | Última grabación confirmada en los 4 canales, con segmentos hasta aproximadamente **17:41:56** |

Todas las horas de la tabla corresponden al 06/11/2026 en Paraguay. Son observaciones fechadas; la presencia de segmentos no certifica calidad de imagen ni que una cámara esté funcionando en este instante.

- DVR 08: comprobación automática **1267**, finalizada a las **17:33:43**, duración **1.868 ms**, **10 búsquedas**. El canal 02 conserva la incidencia de señal abierta; su primera detección registrada es de las 16:48:03. La última grabación y la primera detección de falla son evidencias diferentes: no se inventa una hora exacta de avería.
- DVR 65: comprobación automática **1315**, finalizada a las **17:42:00**, duración **1.688 ms**, **4 búsquedas**.
- Ambos HDD informaron estado explícito Normal, capacidad `953869` y espacio libre `0`, en las unidades del firmware. No se inventó una unidad ni se interpretó espacio cero como daño físico. Los segmentos encontrados aportan evidencia independiente de grabación.
- La búsqueda confirmó los segmentos más recientes; quedaron intervalos antiguos sin revisar. Se muestra «Historial parcialmente revisado» y no se afirma cobertura completa de las 24 horas.

## Operación permanente

El backend está **activo y habilitado** mediante `la-plata-it-monitor-pilot.service`, recuperación `on-failure` con espera de 30 segundos. Cero reinicios inesperados al cerrar la validación. Se probó reinicio controlado y se conservaron permisos, intervalos, próximas ejecuciones y habilitación persistente.

Las búsquedas de grabaciones quedaron activas **solo en los DVR 08 y 65**, cada **60 minutos**, consultando **24 horas**. Al cerrar la comprobación, próximas ejecuciones: sucursal 08 a las 18:33:41 y sucursal 65 a las 18:41:58, salvo pausa administrativa o bloqueo de seguridad.

Se conservaron los cinco dispositivos existentes y sus estados: DVR 01 manual/deshabilitado; DVR 08, DVR 61, DVR 65 y computadora 65 con el monitoreo general que ya tenían autorizado. Solo se añadieron las dos planificaciones de grabaciones solicitadas. No se habilitaron en bloque las 65 sucursales ni se consultaron otros DVR desde las pruebas nuevas.

Release final: `20261106T203156Z-4b0b024f`. HTTPS real validado desde Tauri, autorización DPAPI restaurada y operaciones administrativas verificadas por el backend. No se solicitó inicio de sesión interactivo ni se transfirieron credenciales de DVR al cliente.

## Interpretación horaria confirmada

Las primeras consultas revelaron que ambos DVR entregan horas locales con etiqueta UTC en los metadatos de búsqueda. El usuario contrastó grabaciones de las 17:17 del DVR 08 y las 17:19 del DVR 65 en iVMS-4200.

Se agregó un perfil **por dispositivo**, configurado desde Tauri con referencias de esa validación. Ajusta los intervalos enviados y normaliza los timestamps recibidos a UTC. Utiliza el offset explícito del reloj del DVR; en el equipo 65 evita aplicar una antigua regla DST que discrepa con su hora explícita actual.

El perfil predeterminado sigue siendo `protocol`; no se corrigen otros DVR automáticamente. Las alertas de ausencia continua requieren referencia de validación horaria. Cambiar la interpretación horaria separa la evidencia utilizada como última conocida y reinicia la confirmación de reglas. **No se modificaron resultados históricos ni la configuración horaria de los DVR.** Los primeros checks 1184, 1225 y 1287 permanecen consultables con su interpretación original; la interfaz distingue horarios aún no validados.

## Funciones disponibles

- Búsquedas manuales y automáticas independientes de señal y HDD, para 15 minutos, 24 horas o 7 días.
- Estado por canal: grabación encontrada, ausencia de coincidencias o sin verificar. Fecha del segmento más reciente, fin del segmento, período, antigüedad y señal con su propia fecha de observación.
- Última evidencia confirmada conservada aunque una búsqueda posterior no encuentre segmentos; se identifica como evidencia anterior al período actual cuando corresponde.
- Intervalos, período y política configurables por DVR desde Windows. La API admite excepciones de política por canal.
- Incidencias y avisos internos de grabación integrados con las pestañas existentes, con historial, filtros y transiciones únicas.
- Ausencia confirmada bajo una política continua: apertura después de dos verificaciones automáticas consecutivas; recuperación después de dos satisfactorias. Autenticación, incompatibilidad, reloj dudoso, respuesta inválida o búsqueda incompleta no confirman falla física.

La modalidad **no impide buscar ni guardar segmentos**. Solo determina si una ausencia puede convertirse en incidencia. Los pilotos quedaron con política `unknown`, porque no se confirmó una expectativa continua por canal. Se registra toda evidencia, pero no se genera una alarma por ausencia que podría corresponder a falta de movimiento. Para habilitar esa alarma debe definirse la política continua y su tolerancia, incluyendo excepciones para canales sin uso.

## Límites y seguridad

- Máximo global de dos diagnósticos y **una búsqueda automática de grabaciones simultánea**, compartidos entre instancias mediante PostgreSQL.
- Una misma fila de lease por dispositivo impide solapar diagnóstico general y grabaciones. Lease de grabaciones de 120 segundos, plazo de consulta de 45 segundos, cancelación y revalidación de habilitación, revisión, destino, credenciales y guardián antes de cada solicitud.
- Máximo 64 búsquedas por DVR y ejecución, cuatro por canal y cuatro páginas por intervalo. Son límites de consultas lógicas; el transporte conserva sus intercambios acotados de autenticación.
- Búsqueda automática desde los últimos 15 minutos hacia intervalos más antiguos. Los intervalos vacíos pueden cubrir el período completo con hasta cuatro tramos; una respuesta densa se pagina o subdivide dentro de los mismos límites. Los resultados parciales no se convierten en ausencia.
- Se conservaron los límites de CPU, RAM, tareas e I/O y el guardián. No se modificaron nftables, Nginx, SSH, rutas ni autorizaciones de destinos en esta etapa.
- Credenciales AES cifradas y clave externa existentes; permisos administrativos y HTTPS intactos. No se copiaron secretos al proyecto ni se descargaron videos.

Los metadatos comprueban existencia de segmentos. No certifican integridad visual, calidad de imagen ni continuidad exhaustiva de todos los intervalos antiguos. La detección de ausencia continua comprueba el período posterior a la última evidencia o una ventana completa sin segmentos; no inventa huecos en partes del historial que no se revisaron.

## Migraciones aplicadas

Solo sobre `laplata_monitor_pilot`, con respaldo cifrado previo, revisión de destino y checksums de todas las migraciones anteriores:

| Migración | Contenido | SHA-256 |
|---|---|---|
| `015_automatic_recordings.sql` | Planificación separada, políticas por canal, última evidencia y cursor independiente de incidencias; habilitación inicial desactivada | `666688ffccc0f1dc4391df89a3deac0d8479ed1235e1f89974c3a5f3f12dffb5` |
| `016_recording_time_profile.sql` | Perfil temporal y referencia de validación obligatoria para interpretación local y alertas continuas | `53b2b7aec2765c8196e54c6d438b0e58050b43630a66e4a95b21819f9e80fd14` |

No se alteró ninguna migración ya aplicada. Las dos planificaciones se habilitaron después, mediante acciones administrativas desde la aplicación. Se otorgaron únicamente permisos de las tablas nuevas a los roles exclusivos de ejecución y respaldo del piloto.

## Pruebas

| Grupo | Resultado |
|---|---|
| Suite completa con PostgreSQL independiente y DVR simulados | **487 backend + 153 interfaz**, cero fallos y cero omitidas |
| Interfaz de grabaciones y ajustes finales | **23 aprobadas** |
| Ensayo final nativo Ubuntu 24.04 / Node 24 / PostgreSQL 16 | **16 aprobadas**, PostgreSQL temporal, red privada y sin capacidades del host |
| Tauri real: HTTPS, configuración y diagnósticos generales de ambos DVR | 5 comprobaciones aprobadas |
| Tauri real: perfiles horarios de 08 y 65 | Una comprobación aprobada por equipo |
| Tauri final: resultados, fechas, señal e historial automático | 4 comprobaciones aprobadas; cero consultas directas del cliente a DVR |
| Reinicio y recuperación | Planificaciones persistentes y próximas ejecuciones conservadas; guardián satisfactorio |

Se probaron ausencia por movimiento, ausencia continua, dos fallas/dos recuperaciones, notificaciones, rollback de configuración inválida, errores de autenticación, cancelación, conservación de evidencia, fechas futuras, paginación, intervalos recientes y etiquetas temporales locales. Las pruebas previas de XML/JSON, DVR de 4/8/16 canales, HDD y señal siguieron pasando.

Los ensayos temporales se limpiaron y no expusieron listeners 55431/55432 en la red del host. Una validación del cliente coincidió con el reinicio controlado; se repitió una vez disponible el servicio y pasó. Evidencias en `evidence/`, incluidas capturas y los JSON `ubuntu/final-FINAL.json`, `initial-PILOT-8.json` y `initial-PILOT-65.json` —el prefijo identifica la carpeta de evidencia, no el firmware ni la versión del resultado—.

## Archivos principales

- Backend: `src/diagnostics/service.js`, `recording-health.js`, `overview.js`; `src/monitoring/service.js`, `recording-service.js`; `src/routes/monitoring.js`; `src/incidents/evaluate.js`, `service.js`; `src/notifications/service.js`; `src/adapters/recorders/hikvision/recordings.js`; `src/app.js`.
- Frontend: `js/recording-monitoring-app.js`, `recordings-app.js`, `diagnostics-app.js`, `incidents-app.js`, `notifications-app.js`; `index.html`, `css/styles.css`.
- Pruebas: `backend/test/automatic-recordings*.test.js`, `desktop/test/automatic-recordings.test.js`.
- Empaquetado y despliegue: `backend/scripts/verify-client-provenance.cjs`, `build-linux.cjs`; esta carpeta contiene manifiestos, scripts de instalación/revisión/reversión, ensayos y evidencia.
- Base: migraciones 015 y 016 indicadas arriba. Los archivos de las etapas anteriores se conservaron.

## Artefactos finales

- Backend incremental: `deployment/linux/production-6531/package-r4.zip`, 883 archivos inventariados más `MANIFEST.json`; SHA-256 **`65293b3a936dc636d80ebff039afa3a2766e16ef23208073fcad6593740f0a90`**.
- Cliente: `artifacts/LaPlataITMonitor-6531.exe`; SHA-256 **`b24c8c627b414a3d1936a7cf52dfed7daa78cde4e2feeac8853bb11fab8a20a5`**.

El paquete excluye .env, credenciales, certificados, frontend, Tauri y pruebas. Requiere la instalación anterior y sus herramientas protegidas: no es un instalador para un servidor vacío. Las revisiones anteriores se conservaron; no se hizo push.

## Uso y verificación

1. Abrir el ejecutable 6531, conectar a `https://10.0.111.140:9443` y entrar en Dispositivos.
2. Seleccionar un DVR y abrir «Grabaciones automáticas en Ubuntu» → «Consultar estado automático».
3. Revisar intervalo, período, política y compatibilidad horaria antes de guardar. No seleccionar una corrección horaria ni una expectativa continua sin comprobarlas en ese equipo.
4. Consultar «Historial de grabaciones». La columna de evidencia muestra el fin del segmento cuando está disponible, con fecha de Paraguay. Señal, grabación y sus fechas permanecen separadas.
5. La actualización del historial consulta datos guardados cada 30 segundos después de consultar la configuración habilitada; no inicia ISAPI. Cerrar Windows no detiene Ubuntu.

Pruebas locales seguras:

```powershell
node backend/scripts/test-replacement.cjs
node --test desktop/test/automatic-recordings.test.js desktop/test/recordings.test.js
```

Lecturas administrativas en Ubuntu:

```bash
systemctl is-active la-plata-it-monitor-pilot.service
systemctl is-enabled la-plata-it-monitor-pilot.service
systemctl show la-plata-it-monitor-pilot-guard.service -p Result -p ExecMainStatus
sudo -u postgres psql -X -d laplata_monitor_pilot -c "SELECT device_id,enabled,interval_seconds,period,mode,time_basis,last_check_id,next_due_at FROM device_recording_monitoring ORDER BY device_id"
```

No repetir los scripts `pilot.py` como prueba rutinaria: adelantan explícitamente una ejecución real del equipo seleccionado. Para operación normal usar la planificación o los botones de verificación manual.

## Respaldo, almacenamiento y reversión

Se confirmó respaldo cifrado posterior al esquema 16 y conservación de los respaldos previos. La custodia y las claves externas existentes no se cambiaron. Esta etapa no restauró la base operativa. La prueba nativa utilizó exclusivamente datos ficticios.

Al cierre: alrededor de **64,1 GiB libres**, base del piloto **11,1 MiB**, WAL **32 MiB** y respaldos cifrados **2,1 MiB**. Son mediciones actuales, no cuotas. El historial crece con canales y consultas; a los máximos de 64 búsquedas + hora + 16 canales + resumen, 65 DVR cada hora podrían producir aproximadamente 127.920 filas de comprobación al día. Debe medirse el tamaño e índices al ampliar progresivamente. Se conservan los umbrales del guardián y no se añadió borrado automático de históricos.

Reversión inmediata de la corrección, solo si se autoriza por una falla crítica:

```bash
sudo python3 /home/lpsupp/production-6531-upload/upgrade.py rollback
```

El procedimiento pausa las grabaciones, detiene solo el monitor durante el mantenimiento, restaura release/herramienta/configuración anterior y verifica salud. Conserva las migraciones y todos los datos. El monitoreo general conserva su autorización persistente. Se deben revisar perfiles y compatibilidad antes de reactivar grabaciones con una versión anterior. No se ejecutó la reversión porque las validaciones finales fueron satisfactorias.

## Próximos pasos

No quedan bloqueos críticos en los dos pilotos validados. Para cada DVR adicional: destino autorizado, credenciales cifradas, compatibilidad horaria comprobada y habilitación administrativa individual. Las alertas de ausencia continua requieren definir qué canales deben grabar continuamente y su tolerancia; una ausencia por movimiento seguirá siendo informativa. La ampliación a las 65 sucursales debe hacerse progresivamente, midiendo carga e historial; no se realizaron sondeos masivos ni se habilitaron las grabaciones de otros DVR.
