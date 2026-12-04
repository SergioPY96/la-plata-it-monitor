# Piloto real ChanStatusList — sucursal 01

20/11/2026. **Código desplegado y piloto programado; validación de varias lecturas reales todavía pendiente.** Este informe no declara que el ensayo haya finalizado ni autoriza habilitación global.

## Estado actual comprobado

- Ubuntu ejecuta `6.5.42-chanstatuslist-pilot`, revisión **33**, release `20261120T130400Z-0e56934a`.
- Backend, HTTPS, guardián, programador y observador están activos. El guardián volvió a completar ciclos satisfactorios después de corregir el observador.
- Esquema PostgreSQL **019**, sin migraciones nuevas; respaldo cifrado verificado antes de cada despliegue y versiones anteriores conservadas.
- El parser experimental permanece deshabilitado por defecto. Solo el DVR **5 de sucursal 01**, DS-7108HGHI-M1/V4.83.610, tiene una autorización específica con caducidad.
- El DVR **67 de sucursal 63**, con los cuatro Lite, no tiene autorización experimental. No se habilitaron otros equipos.
- Ambos mantienen **900 segundos / 15 minutos** de diagnóstico general. No se modificaron los relojes, grabaciones ni otros intervalos.

La evidencia actual está en `EVIDENCIA-ACTUAL.json`. `EVIDENCIA-INICIAL.json` corresponde al intento inicial y no debe confundirse con el estado posterior a la corrección.

## Por qué aún no hay comprobaciones experimentales

El DVR 01 renovó su preferencia legacy a las `12:30:43.249 UTC`. La reevaluación moderna ya programada vence seis horas después. Vaciar esa caché o consultar manualmente antes añadiría tráfico y alteraría el procedimiento autorizado, por lo que no se hizo.

La autorización es efectiva desde **20/11/2026 15:30:43 de Paraguay**, y vence como máximo a las **17:00:43**. Por la posición del siguiente ciclo y los milisegundos de la caché, la primera lectura moderna podría producirse aproximadamente a las **15:30–15:45**. Cuatro lecturas consecutivas, si son válidas, se completarían aproximadamente a las **16:15–16:30**.

El observador retirará la autorización al obtener cuatro comprobaciones coherentes, ante una contradicción, al detenerse o al vencer la ventana. No ampliará el piloto. La caducidad es absoluta y no se renueva al reiniciar el backend.

Hasta la instantánea exportada, el número de muestras experimentales nuevas es **cero**. Las verificaciones normales siguen funcionando mientras se espera.

Durante el ensayo no pulsar «Verificar ahora» ni ejecutar consultas manuales para adelantar resultados: el piloto utiliza exclusivamente el programador existente. Si una operación externa cambia legítimamente la compatibilidad o la disponibilidad y no se completan cuatro ciclos antes de caducar, el informe debe quedar como incompleto, sin extender la ventana automáticamente.

## Contraste independiente aportado por el usuario

Durante esta etapa el solicitante confirmó en iVMS-4200 que los canales **03 y 08** muestran imagen, y luego confirmó también **04, 05, 06 y 07**. La referencia se registró a las `13:04:54 UTC` del 20/11.

| Canal sucursal 01 | Referencia legacy previa | Confirmación iVMS del usuario | Lecturas modernas del piloto |
| --- | --- | --- | --- |
| 03 | PAL / Sin verificar | Tiene imagen | Pendientes |
| 04 | PAL / Sin verificar | Tiene imagen | Pendientes |
| 05 | PAL / Sin verificar | Tiene imagen | Pendientes |
| 06 | PAL / Sin verificar | Tiene imagen | Pendientes |
| 07 | PAL / Sin verificar | Tiene imagen | Pendientes |
| 08 | PAL / Sin verificar | Tiene imagen | Pendientes |

Esto permite contrastar señal real con los flags, pero no equivale a una observación de imagen simultánea con cada ciclo futuro. El informe final distinguirá esa referencia humana de las comprobaciones automáticas almacenadas.

## Controles implementados

`channel-list-pilot.js` exige origen automático, DVR activo, sucursal 01, ID/branch vinculados, modelo/firmware exactos y firma del destino registrado. La autorización incluye referencia administrativa, aprobación, comienzo y vencimiento. La ventana activa máxima es dos horas, con hasta seis horas de espera para respetar la caché de compatibilidad. El servicio vuelve a comprobar vigencia antes de cada lectura y antes de guardar sus resultados.

Los clientes no pueden escribir `capabilities` ni habilitar la opción mediante un formulario, parámetro HTTP o variable local. Las comprobaciones manuales no activan el experimento. Se conservan los permisos ISAPI, credenciales cifradas, transporte aprobado y controles SSRF existentes.

El observador no tiene acceso de red a los DVR: ejecuta bajo `postgres`, sin capacidades Linux, con red privada, solo sockets Unix, código aprobado propiedad de root y escritura limitada a su directorio de resultados. Hace transacciones locales breves con destino fijo `laplata_monitor_pilot`. Las observaciones son de solo lectura; las únicas escrituras de control son agregar y retirar la clave `chanstatuslist_pilot` del dispositivo 5. No se cambiaron roles, permisos ni límites de PostgreSQL.

No lee contraseñas PostgreSQL, claves AES ni tokens administrativos. Su espacio de nombres oculta la configuración privada, el código operativo, los archivos físicos de PostgreSQL y los respaldos. El estado del backend se comprueba mediante guardián fresco, identidad de política atestada, estado systemd y control SQL del programador. Las pruebas HTTPS directas se realizan por el procedimiento protegido de despliegue, no se sustituyen por esas observaciones.

Límites del observador: CPU 10%, RAM 128 MiB, swap cero, 32 tareas, I/O 5 MiB/s lectura y 1 MiB/s escritura, tiempo máximo 8 h 15 min. El generador de informe está separado, sin acceso a PostgreSQL ni a la red. Los trabajos son transitorios; no se habilitaron servicios nuevos al iniciar Ubuntu.

## Incidente detectado, reversión y causa confirmada

El primer despliegue, revisión 31, pasó la salud inicial. El observador original conservaba una conexión del rol de ejecución. A las `12:46:59.127 UTC`, PostgreSQL registró **too many connections for role**: se superó el límite existente de cinco conexiones cuando el guardián necesitó otra. El guardián bloqueó el backend correctamente. El observador retiró su autorización antes de comenzar la ventana, sin lecturas experimentales.

Se ejecutó la reversión segura y se verificaron nuevamente HTTPS, PostgreSQL y programador con el código anterior (revisión 32). Hubo una interrupción durante esa recuperación; no se afirma continuidad sin cortes. No hubo pérdida de historial ni cambios de DVR.

La corrección eliminó la conexión persistente del rol de ejecución. No se aumentó su límite ni se debilitó el guardián. El observador final usa consultas peer locales breves bajo un trabajo confinado, sin privilegios adicionales de Linux. Se comprobó nativamente ese acceso, el estado de solo lectura y la ausencia de conexiones persistentes del observador en el rol de ejecución. El límite permanece en cinco.

El segundo despliegue se basó explícitamente en la versión revertida y verificó nuevamente sus hashes, respaldo y preimágenes contra las fuentes ya probadas nativamente. La revisión 33 quedó saludable; el observador corregido siguió exportando instantáneas a través de varios ciclos del guardián. Las evidencias del intento inicial permanecen bajo `attempt-1` en Ubuntu; no se borraron ni se presentaron como éxito.

## Pruebas realizadas

| Validación | Resultado |
| --- | --- |
| Backend local final | 472 aprobadas, 0 fallos, 37 omisiones condicionales |
| Ubuntu + Node.js 24 + PostgreSQL 16 aislado | 74 aprobadas, 0 fallos, 0 omitidas |
| Fuente nativa | Cuatro archivos exactos, hashes verificados antes de publicar |
| Transporte Linux protegido | Código instalado verificado y probado sin modificar sus políticas |
| Promoción/observador/informe | 6 pruebas aprobadas |
| Acceso local confinado del observador | Peer PostgreSQL correcto, unidad sin capacidades; no usa conexiones del rol de ejecución |
| Compatibilidad PAL/Lite y señal/grabación | Incluida en las regresiones; Lite no se promueve; `record` no confirma segmentos |
| Archivo/integridad de respaldo | Verificado por el actualizador existente antes de los despliegues |
| HTTPS y guardián posterior a corrección | Salud TLS verificada y ciclos satisfactorios |

El ensayo nativo utilizó clúster temporal, red privada y DVR simulados; verificó su limpieza. No aplicó migraciones a producción. El cliente Windows no necesitó cambios: esta etapa afecta al backend; no se recompiló ni publicó Tauri.

## Archivos y funcionamiento del cierre automático

Código de aplicación: `parse.js`, `index.js`, `diagnostics/service.js`, nuevo `diagnostics/channel-list-pilot.js`. No cambió el motor de incidencias. Se conservaron doble confirmación e historial; el piloto no introduce cierres administrativos.

En el proyecto local:

- `BACKEND.log`, `CONTROL.log`: resultados automatizados.
- `PATCH.json`, `NATIVE-PAYLOAD.json.gz`, `promote.cjs`: actualización acotada y validada.
- `EVIDENCIA-ACTUAL.json`: recibos nativos, despliegue y estado comprobado.
- `observe.cjs`, `report.cjs`: observación y reporte, sin consultas DVR.

En Ubuntu, los resultados vivos están en:

```text
/var/lib/la-plata-it-monitor-pilot/channel-list-pilot-observer/data/
  PILOT-APPROVAL.json
  PILOT-OBSERVATIONS.json
  PILOT-FINAL.json          # solo al cerrar correctamente
  PILOT-STOPPED.json        # cuando hay fallo
  INFORME-MUESTRAS.md       # generado al finalizar o fallar
```

El informe mostrará por check y canal fecha/hora Paraguay, `online`, `signal`, `record`, habilitación, estado y contradicciones. No almacena cuerpos completos, contraseñas ni tokens. El parser anterior rechazaba la envoltura; se conserva la comparación con su último resultado legacy anterior, sin volver a consultar el DVR.

Para leer después de la ventana, desde PowerShell local:

```powershell
ssh -t lpsupp@10.0.111.140 "sudo cat /var/lib/la-plata-it-monitor-pilot/channel-list-pilot-observer/data/INFORME-MUESTRAS.md"
```

Ingresar la contraseña solo en el prompt SSH/sudo, no agregarla a comandos ni archivos. No se promete descarga local automática; el informe se genera independientemente en Ubuntu.

## Parada y reversión

Para interrumpir el piloto:

```bash
sudo systemctl stop laplata-chanstatuslist-branch01-20261120.service
```

El manejador retira exclusivamente la autorización propia y conserva todas las comprobaciones almacenadas. Revisar el recibo de cierre; no matar procesos ni eliminar claves o checks manualmente. Las siguientes comprobaciones recuperarán el método anterior según la caché existente, sin reescribir resultados históricos.

La reversión del código está preparada con `promote.cjs` y `ROLLBACK_CHANSTATUSLIST_PILOT`, condicionada a retirar primero el piloto y verificar integridad del estado. Conserva el esquema 019, versiones y respaldo; falla sin forzar ante diferencias. No restaurar toda la base para revertir un cambio exclusivo de código.

Si reinicia Ubuntu, los trabajos transitorios no se reanudan automáticamente. La autorización específica no se renueva y caduca igualmente; las verificaciones almacenadas en PostgreSQL se conservan. Será necesario revisar resultados y cierre antes de declarar el ensayo completo.

## Recomendación actual

**No habilitar globalmente.** Falta completar los ciclos naturales del DVR 01 y revisar su evidencia por canal frente a la referencia iVMS y las cámaras conocidas 01–02. El cierre automático no constituye aprobación para otros modelos, firmware o sucursales. Los cuatro Lite de sucursal 63 siguen excluidos.
