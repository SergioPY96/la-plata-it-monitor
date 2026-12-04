# Despliegue controlado — compatibilidad de DVR antiguos

Completado el 12/11/2026. Complementa `INFORME.md`, que documenta la investigación y validación previa sin despliegue.

## Versiones y alcance

- Ubuntu 24.04.4 LTS, kernel 7.0.0-42-generic, Node.js 24.18.1 y PostgreSQL 16.15.
- Windows 10 Pro x64, versión 10.0.19045. Cliente Tauri release previamente validado, versión de producto 0.1.0.
- Backend anterior: `6.5.42-clock5`, release `20261111T203931Z-915efb72`.
- Backend actual: **`6.5.42-dvr-streaming`**, release **`20261112T133033Z-1c81ddec`**, revisión 14.
- Esquema: **019**, sin migraciones nuevas ni DDL. Hash conservado: `fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce`.
- Herramientas de despliegue/seguridad sin cambios: `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0`.

Se copiaron únicamente los cuatro archivos de backend revisados en `MANIFEST.json`: adaptador de detección, parser, transporte y servicio de detección de inventario. El release se construyó desde el instalado; no se sustituyó por todo el árbol local ni se incorporaron otras correcciones pendientes, como el transporte de eventos HDD.

La alternativa GET `/ISAPI/Streaming/channels` agrupa transmisión principal/secundaria por entrada de video. El registro conserva identidad autenticada obligatoria y permite que una consulta opcional de almacenamiento termine sin verificar, sin convertir el timeout en falla física. Los errores de autenticación y de seguridad siguen bloqueando el registro. No se cambiaron cámaras, HDD, grabaciones ni horarios de los DVR.

## Secuencia ejecutada

1. SSH con identidad de host conocida; elevación temporal. Lectura de versión, deployment, hashes y los cuatro archivos instalados.
2. Comparación contra el baseline real y construcción de un parche acotado. Transferencia SSH de las fuentes y herramientas de esta promoción al directorio protegido `/var/lib/la-plata-it-monitor-pilot/dvr38-validation`; verificación SHA-256 de los cuatro archivos de soporte.
3. Ensayo nativo con copia del release instalado y solo el parche propuesto. PostgreSQL 16 temporal, red privada, credenciales ficticias, acceso a secretos y PostgreSQL operativo bloqueado, CPU 25%, memoria 384 MiB y límites de I/O por unidad. El clúster temporal terminó y fue eliminado; producción siguió activa durante el ensayo.
4. Promoción mediante las primitivas del actualizador ya existente: integridad completa del release, controles de configuración, guardián, unidades, nftables propio y ajeno, respaldo cifrado, snapshot y publicación atómica. El adaptador solo cambia alcance y evidencia de esta promoción; no reemplaza el manager ni sus políticas.
5. Respaldo cifrado nuevo verificado **antes de detener el backend**. Reinicio controlado del monitor, validación del guardián, HTTPS, PostgreSQL, programador y temporizadores. Inicio registrado a las **10:30:52, Paraguay**; verificación final de promoción a las 10:30:55.
6. Lecturas de diagnóstico del DVR 38 con el código instalado, sin modificar el equipo ni volver a registrarlo. Comprobación de resultados automáticos posteriores al reinicio de otros DVR.
7. Prueba real Tauri/Windows → HTTPS por IP → Ubuntu → PostgreSQL. Actualización reversible del acceso directo.

No se modificaron PostgreSQL, Nginx, SSH, nftables, certificados, credenciales, habilitaciones ni intervalos para conseguir el arranque. El programador recuperó su estado anterior; no se habilitaron nuevos equipos. Se cerraron la sesión SSH y la autorización sudo temporal al terminar.

## Respaldo y reversión

Respaldo conservado en Ubuntu:

`/var/backups/la-plata-it-monitor-pilot/20261112T133030539Z-452cb3a6.dump.cms`

SHA-256: `3de9d92cd4b7cc8d6fa9faab3e837ad9d8859b63d49905ea3109de26a580805d`.

Se verificaron finalización satisfactoria del proceso de respaldo y coincidencia con su manifiesto. Esta promoción de código no requirió restaurar la base; no se presenta como una restauración real nueva del respaldo recién generado. Se conservan los procedimientos anteriores de recuperación y el release previo. La reversión recupera código, manteniendo esquema 019, historial y reloj a cinco minutos.

Comando de reversión, únicamente si se decide revertir esta promoción y no hubo otra actualización posterior:

```sh
sudo /usr/bin/node -e "require('/var/lib/la-plata-it-monitor-pilot/dvr38-validation/promote.cjs').rollback('ROLLBACK_DVR_STREAMING_ONLY').then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('Reversion no completada; revisar el monitor');process.exitCode=1})"
```

El mecanismo verifica el baseline y las protecciones, recupera el release previo mediante snapshot/publicación, vuelve a autorizar el arranque y valida la salud. Ante un fallo de la propia recuperación detiene exclusivamente el monitor. Se probó el rechazo de evidencia inválida y la recuperación ante fallo simulado del candidato mediante el orquestador existente; no se provocó un fallo ni un rollback real en producción después del despliegue satisfactorio.

Para Windows, restaurar `shortcut-before.lnk` sobre el acceso directo del escritorio. Se conservaron ambos ejecutables. No es necesario restaurar PostgreSQL para revertir únicamente este cambio de código.

## Validación del DVR 38 y demás equipos

El DVR 38 ya estaba registrado como dispositivo 46. Se confirmó DS-7104HGHI-F1, firmware V3.4.88, identidad autenticada, cuatro entradas y HDD explícitamente normal. `/ISAPI/System/Video/inputs/channels` respondió HTTP 200; el endpoint moderno respondió 404, correctamente clasificado como incompatible. No se reprodujo el timeout anterior.

Streaming respondió HTTP 200 con ocho transmisiones y cuatro entradas: 101/102→1, 201/202→2, 301/302→3, 401/402→4. Se verificó además el recorrido alternativo con las respuestas reales capturadas y una reproducción controlada de incompatibilidad de los métodos previos. No se confundió la configuración de una transmisión con señal o grabación comprobadas.

Después del reinicio, PostgreSQL registró nuevas comprobaciones `automatic_isapi`, categoría `normal`, de sucursales **01, 08, 09, 10, 11, 14, 18, 19, 20, 24, 25, 30, 31, 36, 37 y 65**. Algunas conservan estados críticos/advertencias por observaciones de equipos; categoría normal significa que la consulta fue procesada, no que todos los dispositivos estén sanos. No se cerraron incidencias ni se borró historial para presentar un resultado satisfactorio.

Consulta final: 42 dispositivos, 216 canales, 73.688 checks y 19 migraciones. Los tres checks históricos identificados en la investigación siguieron presentes. La comprobación del actualizador confirmó configuración administrativa, sucursales, dispositivos, agendas de grabaciones y migraciones conservadas.

## Windows

Se reutilizó el cliente estable porque esta corrección reside exclusivamente en Ubuntu. No hubo cambios del frontend ni recompilación innecesaria. Se creó una copia verificada:

`C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-dvr-compatible.exe`

SHA-256: `75ec37fd50f261f1db5618979cf879c692809986ae0fb1c810a84903721fc8a1`, idéntico al cliente anterior validado.

El acceso directo `C:\Users\5200788\Desktop\La Plata IT Monitor.lnk` apunta a esa copia y describe el backend Ubuntu compatible con DVR antiguos. El acceso previo se respaldó en esta carpeta; no se cerró a la fuerza la ventana de usuario existente.

La prueba nativa confirmó HTTPS con validación TLS normal, panel sin login interactivo, lectura de incidencias e historial, relojes a 300 segundos y visualización del DVR 38 con cuatro canales y estado técnico guardado. Resultado: **cero errores JavaScript, cero escrituras de dispositivos y cero conexiones directas al DVR desde Windows**. Evidencia: `windows-dvr-compatible.json`, `windows-dvr-compatible.png` y `windows-dvr38.png`.

El primer intento del arnés Windows esperaba la respuesta de “Estado técnico guardado” sin pulsar el botón; la aplicación ya había cargado correctamente el DVR. Se corrigió el arnés para pulsar esa acción de lectura, y la repetición pasó. No se modificó la aplicación ni se ejecutó “Verificar ahora” para superar esa espera.

## Pruebas y estado final

| Validación | Resultado |
|---|---|
| Backend completo, incluida seguridad de promoción | 364 aprobadas, 0 fallidas, 32 omitidas por requisitos de integración |
| Windows completo, corrección previa | 156 aprobadas, 0 fallidas, 1 omitida |
| PostgreSQL local aislado y flujo de interfaz | 22 backend + 9 interfaz, sin fallos ni omisiones |
| Ensayo nativo Node.js 24 / PostgreSQL 16 | 31 aprobadas, 0 fallidas, 0 omitidas |
| Alcance de promoción, respaldo y reversión simulada | 3 aprobadas, 0 fallidas |
| Windows nativo contra Ubuntu actualizado | Aprobado, TLS normal y DVR 38 visible |
| Servicio, red propia, guardián y respaldos | Activos; backend habilitado, `NRestarts=0` |

El backend quedó activo y permanente; el programador conserva su estado activo y los permisos previos. Reloj a 300 s y demás frecuencias sin cambios. No se realizaron barridos ni diagnósticos manuales masivos. No se modificaron DVR ni se hizo push.

## Paquete y evidencias

Paquete acotado de actualización: `artifacts/la-plata-dvr-streaming-update-20261112.zip`.

SHA-256: `45d01e07688c71c079600f3187757aec3ffc385b9dd55b20a9509f7a76d967d8`.

Contiene únicamente `MANIFEST.json`, `PATCH.json`, `promote.cjs`, `native-tests.py` y `NATIVE-BUNDLE.json`; cinco entradas verificadas contra sus hashes, sin secretos reales ni `.env`. No reemplaza los paquetes completos anteriores. La transferencia para esta ejecución fue por SSH con comprobación de hashes del contenido, no una instalación ciega del ZIP.

Evidencias: `BEFORE.json`, `MANIFEST.json`, `REVIEWED.diff`, `NATIVE.json`, `APPLIED.json`, `FINAL.json`, `DATABASE-AFTER.json`, `DEPLOYED-DVR38.json`, `PACKAGE-AUDIT.json`, `WINDOWS-SHORTCUT.json`, capturas y registros de pruebas. El timeout histórico sigue sin una traza que permita atribuir su endpoint exacto; la corrección de robustez y su funcionamiento desplegado sí quedaron validados.
