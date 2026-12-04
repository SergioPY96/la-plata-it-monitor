# Despliegue de metadatos ISAPI — 18/11/2026

Backend **6.5.42-channel-metadata**, release **20261118T164403Z-e272b718**, revisión 29. Windows: **LaPlataITMonitor-channel-metadata-r1.exe**; acceso directo actualizado y cliente anterior conservado. Publicación backend: 2026-11-18T16:44:29.130Z (UTC; 13:44 de Paraguay).

## Validaciones

| Comprobación | Resultado |
| --- | --- |
| Ubuntu 24.04 / Node.js 24 / PostgreSQL 16 aislado | 68 aprobadas, cero fallidas/omitidas; red privada y cluster temporal eliminado. |
| Backend completo final | 427 aprobadas, cero fallidas; 37 integraciones condicionales omitidas en esta ejecución. |
| Escritorio completo | 190 aprobadas, cero fallidas; 4 condicionales omitidas. |
| Control de promoción | 3 pruebas: alcance exacto, rechazo de recibo nativo inválido y respaldo obligatorio. |
| Tauri real antes de publicación | Metadatos simulados en respuestas GET, manteniendo estados independientes; sin escrituras ni tráfico directo a DVR. |
| Tauri real después de publicación | HTTPS validado por Windows, autorización protegida recuperada sin clave manual; Dispositivos, Sucursales y Alertas consultables. Nuevos metadatos reales comprobados. |
| HTTPS / PostgreSQL / guardián / programador | Salud satisfactoria; temporizadores y seguridad conservados. |
| Migraciones / intervalos / DVR | Cero migraciones y cero cambios de intervalos o configuraciones de DVR. |

El primer ensayo nativo falló por un fixture XML K1 omitido del paquete de pruebas. Se incluyó el archivo exacto y se repitió toda la batería (sin cambiar el parser ni las expectativas). La primera automatización Tauri necesitó la CA pública verificada en su proceso Node; no se desactivó TLS. Se corrigió también una carrera del script al seleccionar el dispositivo antes de terminar la carga. Una ejecución backend paralela falló en una prueba existente con presupuesto de 55 ms: pasó aislada (10/10) y en la suite completa secuencial, sin alterar código ni plazos. Se conservan los registros de estos intentos.

## Lecturas naturales y comparación

La auditoría anterior registró 68 canales no verificables en 25 DVR. Justo antes de publicar ya había **70**: los canales 02 y 04 de sucursal 28 habían pasado a no verificables antes de esta actualización (AUDIT-TO-BEFORE.json).

| Estado de señal en últimos diagnósticos | Antes de publicar | Después |
| --- | ---: | ---: |
| Con señal | 211 | 211 |
| Sin señal | 23 | 23 |
| No verificable | 70 | 70 |

Captura posterior: 2026-11-18T16:59:07.400439+00:00. 63/63 DVR con comprobación posterior al despliegue. Todos completaron al menos un ciclo natural. **300 canales con metadatos legacy guardados**. De los 68 originales, 68 siguen no verificables; 0 no tienen observación comparable en la captura final. Las variaciones reales por canal se enumeran en COMPARACION.json; no se atribuyen al parser sin evidencia.

En la ventana final, 48 canales reportan PAL y 18 variantes 1080P Lite que esta etapa no incorpora como evidencia de señal. Los cuatro canales de sucursal 28 no aportan estos metadatos. Los 66 indicadores legacy de habilitación son verdaderos, lo que no prueba señal. Causas entre canales actualmente desconocidos con metadatos: {"resolution_not_validated":66}. Los motivos describen la respuesta recibida (resolución ausente, vacía, no validada o tipo no interpretable). Un indicador habilitado/deshabilitado o una resolución configurada no confirma cámara instalada, señal, canal libre ni grabación. El parser conserva exactamente las mismas reglas de clasificación de señal; ninguna respuesta se convierte en incidencia por añadir metadatos.

No se adelantaron ciclos, no se llamaron diagnósticos manuales en producción ni se abrieron nuevos endpoints. Las pruebas de caché verificaron el mismo número de llamadas: dos solicitudes en el caso caliente simulado (canales y HDD); identidad y compatibilidad mantienen sus vencimientos. No se presenta este cambio explicativo como una reducción adicional de operaciones.

## Respaldo, configuración e historial

Respaldo cifrado previo: `/var/backups/la-plata-it-monitor-pilot/20261118T164342536Z-064d4679.dump.cms`.

SHA-256: `60581611495182ff641b68f2b3f61e25f7a6fa809bd3e4ff84d625c914e78598`.

Release anterior conservado: `20261116T150115Z-d9f1a25a`. La promoción validó manifiestos, hashes de los tres módulos y recibo de ensayo nativo, manteniendo las herramientas 6.5.18, atestaciones y políticas existentes. La reversión automática quedó disponible ante fallos de inicio o salud; no fue necesaria. La integridad del respaldo se verificó; esto no se presenta como una nueva restauración del respaldo operativo.

Se conservaron 63 DVR, 304 canales y las configuraciones existentes: tres DVR a 300 s, 60 DVR a 900 s, una computadora a 900 s, relojes a 300 s y grabaciones a 3600 s. El esquema sigue en 019. Los checks aumentaron de 515243 a 516027; preservación de todos los IDs anteriores al corte verificada: **true**. Incidencias: 175 → 175; activas 27 → 27; resueltas 148 → 148. Los cambios automáticos legítimos permanecen en su historial; no se cerraron manualmente incidencias ni se reescribieron resultados.

Los metadatos se añaden solo a nuevos checks.details. No se copiaron claves de DVR ni secretos al cliente/repositorio; no se modificaron credenciales, .env, Nginx, nftables, servicios ajenos ni DVR. No hubo push.

## Recuperación

Si aparece una regresión y el baseline no cambió, ejecutar en Ubuntu con autorización administrativa:

```bash
sudo node -e 'require("/var/lib/la-plata-it-monitor-pilot/channel-metadata-validation/promote.cjs").rollback("ROLLBACK_CHANNEL_METADATA").then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error("Reversion no completada: revisar monitor sin forzar controles");process.exitCode=1})'
```

Restituir en Windows el acceso directo conservado en `La Plata IT Monitor.before-metadata.lnk`, que apunta al ejecutable anterior. No borrar metadatos nuevos ni restaurar la base operativa para revertir este cambio aditivo. Si cambió la versión o configuración posterior, revisar antes de ejecutar la reversión y no omitir validaciones.

## Evidencia

NATIVE.json/NATIVE.tap, APPLIED.json, PROMOTION-BEFORE.json, BEFORE.json, AFTER-CYCLES.json, CYCLE-PROGRESS.json, FINAL-SERVICE.json, COMPARACION.json, suites finales, WINDOWS-NATIVE-FIXTURE.json, WINDOWS-NATIVE-LIVE.json, capturas reales y SHORTCUT.json. Los perfiles temporales bloqueables se conservan; no se forzó su eliminación. Los clusters temporales Ubuntu de ambas ejecuciones se detuvieron y eliminaron al terminar.
