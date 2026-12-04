# Mensajes de conexión durante detección y registro de DVR

Implementado y desplegado el 12/11/2026 en Ubuntu y Windows.

## Comportamiento

Todos los mensajes de detección incluyen el contexto validado del formulario. Ejemplo:

`Sucursal 38 · 172.168.138.8 — DVR sin comunicación. Verifique que esté encendido y conectado a la red.`

| Evidencia | Mensaje |
|---|---|
| Fallo de conexión o timeout sin respuesta HTTP recibida | DVR sin comunicación. Verifique que esté encendido y conectado a la red. |
| Autenticación del DVR rechazada | Error de autenticación. Verifique las credenciales y los permisos del DVR. |
| Función incompatible | Función no compatible. |
| Timeout después de una respuesta HTTP del DVR | Respuesta del DVR demasiado lenta. |
| Timeout sin información suficiente de respuesta | La detección superó su tiempo límite. No se pudo confirmar la respuesta del DVR. |
| Fallo de comunicación Windows → backend | No se pudo comunicar con el servidor central. Verifique la conexión y vuelva a intentar. |

El texto sobre encendido es una comprobación sugerida; **no afirma que el DVR esté apagado**. Un puerto TCP abierto no se presenta como prueba de una respuesta ISAPI. La evidencia usada es una respuesta HTTP, incluido un desafío Digest, o una respuesta anterior dentro de la misma detección. Una respuesta del DVR seguida de timeout sigue identificándose como lentitud, aunque la operación autenticada no termine.

Los errores de autorización administrativa del cliente, TLS y configuración conservan sus mensajes específicos y controles existentes; no se confunden con credenciales rechazadas del DVR.

Si falla una consulta opcional de canales o HDD, la vista previa muestra el motivo y permite confirmar el registro cuando la identidad y autenticación necesarias ya están verificadas. Una incompatibilidad del método moderno recuperada por legacy/Streaming queda en los detalles, sin presentar un error fatal. Nunca se infieren daño físico, señal o grabación de una consulta opcional no completada.

Los detalles técnicos están cerrados inicialmente bajo “Detalles técnicos”: endpoint fijo, categoría, HTTP cuando existe y duración. Se filtran las rutas y campos permitidos; no se reflejan cuerpos XML/JSON, contraseñas, encabezados Authorization ni datos arbitrarios del error. Se mantienen los intentos técnicos en las detecciones guardadas; no se creó una tabla ni un registro adicional de los fallos previos a la confirmación.

## Archivos funcionales modificados

- `backend/src/adapters/recorders/hikvision/transport.js`: evidencia de respuesta HTTP durante todo el intercambio Digest y conservación del estado HTTP al agotar plazos o interrumpirse la respuesta. Se mantienen categorías, límites, TLS, autenticación y lista de endpoints permitidos.
- `backend/src/adapters/recorders/hikvision/discovery.js`: agrega etapa, evidencia acumulada de respuesta e intentos a errores de detección. Conserva la identidad autenticada obligatoria y el tratamiento no fatal de consultas opcionales.
- `backend/src/routes/discovery.js`: expone exclusivamente el resumen técnico permitido para errores de detección, dentro de las rutas administrativas existentes.
- `frontend/js/inventory-api.js`: conserva el diagnóstico recibido junto con el error tipado; no refleja el texto técnico privado del servidor.
- `frontend/js/discovery-app.js`: mensajes contextualizados, distinción entre conexión al backend y al DVR, advertencias opcionales y detalles desplegables. Se conservan confirmación explícita, limpieza de credenciales y protección frente a respuestas tardías.

Pruebas añadidas: `backend/test/discovery-communication.test.js`, `backend/test/dvr-connection-promotion.test.js` y `desktop/test/discovery-communication.test.js`. Las herramientas, paquetes y evidencias de esta promoción están en esta carpeta. No se modificaron `.env`, claves, certificados, configuración de DVR ni migraciones.

## Despliegue Ubuntu

- Plataforma confirmada: Ubuntu 24.04.4 LTS, Node.js 24.18.1 y PostgreSQL 16.15.
- Anterior: `6.5.42-dvr-streaming`, release `20261112T133033Z-1c81ddec`.
- Actual: **`6.5.42-dvr-messages`**, release **`20261112T135252Z-f3b4553b`**, revisión 15.
- Esquema conservado: **019**, hash `fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce`.
- Herramientas de seguridad conservadas: `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0`.

Se reutilizaron las primitivas del actualizador existente: integridad del release completo, comparación del baseline real, snapshot, respaldo cifrado, publicación atómica, autorización persistente revocable, guardián y comparación de configuraciones/protecciones. Se sustituyeron únicamente los tres archivos de backend indicados en el manifiesto. No se copiaron otras modificaciones locales pendientes ni todo el árbol de desarrollo.

La captura inicial de un archivo instalado con CRLF normalizó sus saltos de línea; la comparación SHA-256 rechazó esa captura. Se repitió la lectura conservando los bytes exactos y la validación pasó. No se alteró el archivo instalado ni se relajó el control de integridad.

Antes de promover se ejecutaron **37 pruebas nativas**, con Node.js 24 y PostgreSQL 16 temporal, red privada, datos ficticios, secretos reales y PostgreSQL operativo inaccesibles, límites de CPU/RAM/I/O y limpieza del clúster temporal. No se consultaron DVR durante ese ensayo.

La promoción creó y verificó un respaldo nuevo antes de detener el monitor. El backend reinició de forma controlada y quedó activo/habilitado, `NRestarts=0`, salud lista, HTTPS verificado y programador activo. Arranque registrado a las **10:53:41, Paraguay**; promoción verificada a las 10:53:44. No hubo DDL ni cambios de intervalos, permisos de destinos, habilitación de dispositivos o políticas de red.

Al cierre estaban activos el backend, la unidad de red propia, el temporizador del guardián y el de respaldos. Las configuraciones administrativas, sucursales, dispositivos, grabaciones y migraciones coincidían con las anteriores según el verificador del actualizador.

## Validación real

Una sonda de lectura con credenciales existentes recuperadas solo en memoria confirmó el DVR 38: DS-7104HGHI-F1, V3.4.88, cuatro canales y HDD explícitamente normal. Streaming volvió a proporcionar ocho transmisiones correctamente agrupadas en cuatro entradas. Los intentos del código desplegado informaron evidencia de comunicación. No se volvió a registrar el DVR ni se guardaron checks desde la sonda. Se usaron permisos, VPN y bloqueos existentes; la sonda externa no se presenta como una prueba ejecutada dentro del cgroup del servicio.

PostgreSQL confirmó nuevas comprobaciones automáticas procesadas después del reinicio en sucursales **13, 16, 22 y 32**, sin ejecutar un barrido manual. Consulta final: 43 dispositivos, 220 canales, 74.474 checks y 19 migraciones. Los tres checks históricos de referencia siguen presentes. Las cantidades son observaciones en un sistema en uso, no una afirmación de que el inventario esté congelado; este trabajo no registró ni editó dispositivos reales.

La compatibilidad Streaming y los diagnósticos existentes se mantienen. Relojes a 300 segundos; demás frecuencias conservadas. No se cerraron incidencias ni se borró historial para producir un resultado favorable.

## Windows

Windows 10 Pro x64, 10.0.19045. Se compiló el cliente Tauri release y su instalador NSIS mediante `npm run desktop:build`.

Ejecutable utilizado y acceso directo actualizado:

`C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-dvr-messages.exe`

SHA-256: `be0dfdc0636201e4cabbf55f875b338ba2cd806953b9dd2f51309f8b341f72d0`.

La prueba real Tauri → HTTPS por IP → Ubuntu → PostgreSQL confirmó lectura del panel, incidencias, historial y detalle del DVR 38. Resultado: **cero errores JavaScript, cero escrituras reales de dispositivos y cero conexiones directas al DVR desde Windows**.

Adicionalmente se probaron los cinco mensajes y una respuesta satisfactoria con HDD opcional incompatible en el ejecutable nativo, interceptando seis solicitudes de detección en el arnés. Esas respuestas fueron simuladas; no llegaron al backend ni enviaron las credenciales ficticias a un DVR. La comprobación de “Puede confirmar el registro” no pulsó el botón de confirmación ni creó registros reales. La ruta backend y el transporte se validaron separadamente mediante servidores simulados, incluidos Digest, ausencia de respuesta y respuesta parcial lenta.

El acceso previo está conservado como `shortcut-before.lnk` y los ejecutables anteriores siguen disponibles. No se cerraron a la fuerza las ventanas de usuario. Para utilizar los nuevos mensajes, cerrar normalmente la ventana anterior y abrir La Plata IT Monitor desde el acceso directo actualizado.

Evidencias Windows: `windows-dvr-messages.json`, `windows-dvr-messages.png`, `windows-dvr38-real.png`, `windows-optional-unsupported.png`, `WINDOWS-BUILD.json` y `WINDOWS-SHORTCUT.json`.

## Pruebas

| Comprobación | Resultado |
|---|---|
| Backend completo final | **373 aprobadas, 0 fallidas, 32 omitidas** por requisitos de integración |
| Escritorio completo | **164 aprobadas, 0 fallidas, 1 omitida** |
| Node.js 24 / PostgreSQL 16 aislados | **37 aprobadas, 0 fallidas, 0 omitidas** |
| Alcance de promoción, respaldo y rollback simulado | **3 aprobadas, 0 fallidas** |
| Compilación Tauri/NSIS | Satisfactoria |
| Windows nativo con HTTPS y mensajes simulados | Satisfactorio |
| DVR 38, consultas reales de lectura | Satisfactorias |

No se provocaron fallas de autenticación ni interrupciones en equipos reales. Las pruebas de promoción ejercitan rechazo de evidencia inválida y rollback ante fallo simulado del candidato mediante el orquestador existente; no se hizo un rollback real de producción después del éxito.

## Respaldo y reversión

Respaldo nuevo conservado:

`/var/backups/la-plata-it-monitor-pilot/20261112T135248800Z-a0271898.dump.cms`

SHA-256: `c99f61989ed8a5b53121f8d54ea96c7141cf2320fa3e61b92f88910d43acd6eb`.

Se verificaron finalización y checksum; no se presenta como una nueva restauración real de ese respaldo. Es una actualización de código sin cambios de esquema y conserva el procedimiento existente de restauración.

Reversión de esta promoción, si se requiere y no hubo otra actualización posterior:

```sh
sudo /usr/bin/node -e "require('/var/lib/la-plata-it-monitor-pilot/dvr-connection-validation/promote.cjs').rollback('ROLLBACK_DVR_CONNECTION_MESSAGES').then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('Reversion no completada; revisar el monitor');process.exitCode=1})"
```

Verifica el baseline/protecciones y el release previo, recupera código y valida la salud. Conserva esquema 019, datos e intervalos. Si falla la recuperación, detiene exclusivamente el monitor. Para Windows, restaurar `shortcut-before.lnk` sobre el acceso directo del escritorio. No debe usarse la reversión antigua de esquema 018→019 para deshacer estos mensajes.

Paquete backend acotado: `artifacts/la-plata-dvr-messages-update-20261112.zip`. SHA-256:

`1d2fccc3fb2386aa905dd88df3742092d81aa85a8b5a4944617300d00265c0a9`.

Cinco entradas verificadas contra manifiesto: parche, manifiesto, adaptador de promoción y arnés/bundle de ensayo. Sin secretos reales ni `.env`; no sustituye ni elimina paquetes previos. La transferencia realizada fue por SSH con verificación de hashes del contenido.

No se modificaron DVR ni sus grabaciones. No se habilitaron destinos nuevos, alteraron las herramientas de seguridad, ejecutaron migraciones ni hizo push.
