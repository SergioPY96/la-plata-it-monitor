# Aviso de DVR fuera de línea

Implementado y desplegado el 12/11/2026 en Ubuntu y Windows.

## Resultado

- Primera falla de comunicación: **Sin comunicación — pendiente de confirmación**.
- Dos verificaciones automáticas consecutivas confirmadas por la regla existente: **DVR fuera de línea**.
- Explicación: **No se pudo establecer comunicación. Verifique la alimentación eléctrica y la conexión de red. Causa sin determinar.**
- Primera lectura satisfactoria mientras existe una incidencia: comunicación restablecida, recuperación pendiente de confirmación.
- Tras dos verificaciones satisfactorias, la regla existente resuelve la incidencia y queda **DVR en línea**.

No se atribuyen automáticamente los fallos a energía o internet. Los errores de autenticación, TLS, configuración, datos antiguos o de otro destino no confirman fuera de línea. Una lectura manual no reemplaza las dos verificaciones automáticas necesarias para confirmar o recuperar una incidencia.

El resumen de incidencias y la pestaña Alertas presentan el nombre nuevo para incidencias automáticas de conexión de DVR/NVR. Las incidencias resueltas se identifican como tales. El explorador de equipos distingue estado de comunicación, confirmación pendiente, recuperación pendiente y error de autenticación; mantiene fecha, antigüedad y monitoreo habilitado/deshabilitado. “En línea” describe comunicación, no salud completa de HDD, cámaras o grabaciones.

Los avisos activos son incidencias confirmadas todavía no resueltas, con última detección fechada. El estado observado del explorador requiere además información reciente del destino actual; no se presenta un dato antiguo como un diagnóstico en vivo. No se modifican ni eliminan títulos o eventos históricos almacenados para cambiar la presentación.

## Implementación

El motor ya exigía dos fallas para abrir y dos lecturas satisfactorias para resolver. **No se modificó el motor de incidencias ni sus umbrales.** Se reutilizan sus resultados, sin nuevos sondeos o consultas ISAPI al abrir el panel.

Archivos funcionales:

- `backend/src/dashboard/service.js`: proyección de consulta de la regla de conexión y sus incidencias automáticas. Solo confirma fuera de línea con dato reciente, destino coincidente, último check automático correspondiente, racha de dos fallas e incidencia activa. No escribe datos.
- `frontend/js/alerts-app.js`: aviso confirmado, sugerencias de revisión y causa sin determinar; primera evidencia pendiente con texto separado.
- `frontend/js/incidents-app.js`: presentación de incidencias automáticas de DVR/NVR como fuera de línea y distinción de incidencias resueltas. Mantiene equipos de otros tipos e incidencias manuales separados.
- `frontend/js/dashboard-app.js`: estado de comunicación y explicación en el explorador, junto a la observación fechada y demás estados existentes.

Pruebas añadidas: `backend/test/dvr-offline.test.js`, `backend/test/dvr-offline.integration.test.js`, `backend/test/dvr-offline-promotion.test.js` y `desktop/test/dvr-offline.test.js`. Herramientas y evidencias de despliegue en esta carpeta.

No se requieren migraciones ni dependencias nuevas. No se modificaron intervalos, credenciales, certificados, autorizaciones, nftables, configuraciones de DVR o secretos.

## Pruebas

| Validación | Resultado |
|---|---|
| Suite completa backend | 378 aprobadas, 0 fallidas, 33 omitidas por requisitos de integración |
| Suite completa escritorio | 166 aprobadas, 0 fallidas, 1 omitida |
| Ubuntu, Node.js 24 y PostgreSQL 16 temporal | 63 aprobadas, 0 fallidas, 0 omitidas |
| Alcance y controles de promoción | 2 aprobadas, 0 fallidas |
| Compilación Tauri y NSIS | Satisfactoria |
| Aplicación Windows real → HTTPS → Ubuntu | Satisfactoria |

El ensayo nativo copió el release instalado y aplicó únicamente el archivo de backend propuesto. Ejecutó pruebas de compatibilidad de detección, panel e incidencias con PostgreSQL temporal, red privada, límites de CPU/RAM/I/O, credenciales ficticias y secretos/cluster operativo inaccesibles. El clúster temporal terminó y fue limpiado. No se consultaron DVR reales en ese ensayo.

La prueba PostgreSQL nueva verificó: una falla sin incidencia; segunda falla con una incidencia; autenticación diferenciada sin cierre; nueva confirmación sin duplicados; primera recuperación pendiente y segunda recuperación resuelta. Se conservaron los siete checks simulados y sus eventos. No se provocaron fallas reales para ensayar la interfaz.

Los primeros intentos del arnés Windows buscaron un botón dentro del explorador plegado. Se corrigió el arnés para abrir “Explorar sucursales y equipos” mediante su control visible. No se cambió la aplicación para omitir visibilidad ni controles. La repetición pasó.

## Estado real de la sucursal 07

El DVR 07 **volvió a responder durante el período de trabajo**, antes de esta promoción. Las verificaciones generales de las 11:47, 11:52 y 11:57, horario de Paraguay, constaban con categoría normal y dispositivo conectado. La incidencia de conexión quedó **resuelta automáticamente a las 11:47:08** del 12/11/2026.

Por ello la validación Windows confirmó el estado real **DVR en línea**, con observación del 12/11/2026 a las 12:02:11. No se forzó el aviso fuera de línea sobre ese equipo recuperado. Otras incidencias, como la del reloj consultada durante la revisión, son independientes y no se cerraron por este cambio.

El aviso fuera de línea se contrastó en el ejecutable nativo mediante una respuesta de lectura simulada del explorador, identificando el equipo como “DVR SIMULADO — prueba de presentación”. Se verificaron el texto y la causa sin determinar sin escribir en PostgreSQL ni contactar DVR. La conexión real y el aviso simulado tienen capturas separadas: `windows-online07-real.png` y `windows-offline-simulated.png`.

La prueba Windows registró cero errores JavaScript, cero escrituras de dispositivos y cero solicitudes directas a DVR desde el cliente. El panel conserva su refresco de lectura y los relojes a 300 segundos. Evidencia: `windows-dvr-offline.json`.

## Despliegue y estado final

- Versión anterior: `6.5.42-dvr-messages`, release `20261112T135252Z-f3b4553b`.
- Versión actual: **`6.5.42-dvr-offline`**, release **`20261112T145723Z-b03ba23e`**, revisión 16.
- Backend activo/habilitado, `NRestarts=0`; arranque 11:58:15 y promoción verificada 11:58:18, Paraguay.
- HTTPS verificado, programador activo, unidad de red y temporizadores de guardián y respaldos activos.
- Esquema 019 intacto: `fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce`.
- Herramientas de seguridad intactas: `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0`.

La promoción utilizó el mecanismo existente de integridad, respaldo cifrado, snapshot del release previo, publicación atómica, autorización revocable y guardián. Solo sustituyó el archivo del dashboard. Las configuraciones y protecciones se compararon antes/después y coincidieron. No se instaló todo el árbol local ni se incorporaron correcciones pendientes ajenas.

Consulta final de solo lectura: 49 dispositivos, 244 canales, 77.490 checks y 19 migraciones. Son observaciones de un sistema en uso; este trabajo no registró nuevos equipos reales ni cerró incidencias manualmente. Se conservaron datos e historial.

Cliente nuevo:

`C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-dvr-offline.exe`

SHA-256: `d4beaf49113c631d1d11ee98f765cee0e033eac9e0a371987f3cb20507523f14`.

El acceso directo del escritorio apunta al nuevo cliente; el anterior se respaldó como `shortcut-before.lnk` y se conservaron los ejecutables. Las ventanas anteriores no se cerraron a la fuerza. Para ver la nueva presentación, cerrar normalmente la ventana anterior y abrir desde el acceso actualizado.

## Respaldo, paquete y reversión

Respaldo cifrado creado y verificado antes de detener el monitor:

`/var/backups/la-plata-it-monitor-pilot/20261112T145719441Z-a8f627c4.dump.cms`

SHA-256: `4b27b8f0331b5c8379575a2b81f8520f0c6f1585da222f7c245c1055574a6d41`.

Se verificaron finalización y checksum. No se afirma haber hecho una restauración nueva de ese respaldo: es una actualización de presentación/consulta, sin cambios de esquema, que conserva el procedimiento de restauración existente.

Reversión de esta promoción, si se necesita y no hay una actualización posterior:

```sh
sudo /usr/bin/node -e "require('/var/lib/la-plata-it-monitor-pilot/dvr-offline-validation/promote.cjs').rollback('ROLLBACK_DVR_OFFLINE_PRESENTATION').then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('Reversion no completada; revisar el monitor');process.exitCode=1})"
```

Verifica baseline, hashes y protecciones; recupera el código previo y vuelve a verificar la salud. Conserva esquema 019 e historial. El mecanismo mantiene parada segura si falla la recuperación. No se provocó un rollback real de producción tras la promoción satisfactoria; se reutiliza el orquestador existente ya probado y las comprobaciones de alcance de esta promoción.

Para Windows, restaurar `shortcut-before.lnk` sobre el acceso directo del escritorio. No es necesario restaurar bases para deshacer este cambio de código.

Paquete acotado: `artifacts/la-plata-dvr-offline-update-20261112.zip`.

SHA-256: `5bbfd77f99eee4f31e6362dabfa1030fad30c87158df3e50ab19af7ce02a7426`.

Cinco entradas verificadas contra el manifiesto: parche, manifiesto, promotor y arnés/bundle nativo. Sin `.env` ni secretos reales; no reemplaza paquetes anteriores. La transferencia de ejecución fue mediante SSH y comprobación de hashes del contenido.

Evidencias principales: `BEFORE.json`, `MANIFEST.json`, `NATIVE.json`, `APPLIED.json`, `BACKUP.json`, `DATABASE-AFTER.json`, `WINDOWS-SHORTCUT.json`, `PACKAGE-AUDIT.json`, capturas y registros de pruebas. Se cerraron SSH y sudo temporal al terminar. No se modificaron DVR ni se hizo push.
