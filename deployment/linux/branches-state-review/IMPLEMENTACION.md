# Estados de monitoreo: implementación y despliegue

16/11/2026. Actualizado en Ubuntu y Windows, con comprobación real en Tauri.

## Resultado

La API distingue `normal`, `issues` (Falla observada), `partial` (Comprobación parcial), `unverified` (Sin verificar), `no_connection` (Sin comunicación) y `disabled` (Monitoreo deshabilitado).

- Una lectura reciente, autenticada y parcial conserva sus componentes válidos. Señal desconocida no se convierte en pérdida de señal.
- Sin check, lectura antigua, incompleta, configuración distinta o autenticación rechazada: Sin verificar.
- Normal conserva los requisitos de evidencia real. Cero incidencias no lo determina.
- La comunicación sin respuesta se separa de las fallas de cámaras/HDD; el mensaje de fuera de línea confirmado sigue utilizando las reglas anteriores.
- La presentación «Falla observada» distingue el resultado observado de la confirmación de una incidencia. No se modificaron evaluadores, rachas, aperturas, recuperaciones, notificaciones ni historia.

Sucursales muestra el desglose por equipo: comunicación, HDD, señal confirmada/total, pérdida de señal y canales no verificables. Dispositivos y el diagnóstico detallado exponen la misma proyección. Se añadieron filtros de parcial y sin comunicación. Fechas y antigüedad siguen visibles; no se presentan como video en vivo.

La clasificación está limitada al alcance observado: un diagnóstico general Normal no demuestra grabaciones correctas; una prueba TCP sigue comprobando únicamente conectividad. Los formatos de resolución admitidos no se ampliaron en esta etapa ni se asumió que los canales desconocidos estaban deshabilitados.

## Validación real posterior

Fotografía del **16/11/2026 12:02:42, Paraguay**:

| Estado de sucursales | Cantidad |
| --- | ---: |
| Comprobación parcial | **19** |
| Normal | **31** |
| Falla / Con problemas observados | 13 |
| Monitoreo deshabilitado | 2 |

Parciales: **01, 02, 03, 04, 08, 15, 18, 19, 27, 28, 34, 38, 39, 43, 57, 58, 61, 62 y 63**. Las 31 normales conservaron su clasificación. No se transformaron alertas activas en estados sanos.

Tauri real validó la sucursal 01: «Comprobación parcial», HDD normal, **2/8 canales con señal y seis no verificables**. También confirmó 65 sucursales, 63 DVR, autorización recuperada sin login, HTTPS validado, alertas y fechas de Paraguay. Cero escrituras de inventario, cero diagnósticos iniciados por la interfaz, cero conexiones directas a DVR y cero errores JavaScript. Captura: [windows-partial.png](windows-partial.png).

## Pruebas

| Prueba | Resultado |
| --- | --- |
| Backend completo | **422 aprobadas**, cero fallidas; 37 integraciones condicionales omitidas en esa ejecución general. |
| Escritorio completo | **188 aprobadas**, cero fallidas; cuatro condicionales omitidas. |
| Ubuntu / Node.js 24 / PostgreSQL 16 aislados | **44 aprobadas**, cero fallidas, cero omitidas; red privada y base temporal independiente, eliminada al terminar. |
| Regresión con datos normalizados de la auditoría | 19 parciales y 31 normales conservadas; sin consultas de red. |
| Estados negativos | Sin datos, antiguos, autenticación, comunicación perdida, falla explícita y filtros diferenciados. |
| Tauri candidato antes de publicar | Apertura nativa, conexión HTTPS, autorización, inventario y alertas satisfactorios. |
| Tauri después de publicar | Componentes y parcial visibles en la tabla real de sucursal 01. |

La primera suite backend encontró tres rechazos de procedencia por un archivo de interfaz revisado. Se registró una revisión estricta con hashes y snapshot del predecesor aprobado de 6.5.41, sin modificar las aprobaciones antiguas. La suite completa posterior pasó. No se desactivaron verificadores.

La prueba Tauri inicial de la pantalla nueva necesitó abrir el desplegable de filtros y corregir una cadena acentuada mal transportada en el script de prueba. La captura ya mostraba la clasificación correcta; no fue una falla del backend. El ensayo final pasó y sus logs se conservaron.

## Publicación y seguridad

- Backend: **`6.5.42-observation-coverage`**, release `20261116T150115Z-d9f1a25a`.
- Release anterior conservado: `20261116T140519Z-12911cdb` (`6.5.42-isapi-cache-jsonb`).
- Tres módulos backend publicados mediante el actualizador existente, con hashes exactos respaldados por el ensayo nativo. Sin archivos nuevos de ejecución en Ubuntu.
- HTTPS y PostgreSQL listos; programador activo, unidades habilitadas y controles de seguridad conservados.
- **Cero migraciones**; esquema 019 conservado. Configuración comparada antes/después sin cambios de intervalos, habilitaciones ni destinos.
- Se conservaron los intervalos que existían al iniciar esta tarea: tres DVR a 300 s y 60 a 900 s. El piloto 01–05 había sido revertido previamente por su supervisor; esta mejora no lo reactivó.
- No se modificaron DVR, `.env`, credenciales, Nginx, nftables, SSH ni bases ajenas. No hubo push.

Respaldo cifrado previo, integridad verificada:

```text
/var/backups/la-plata-it-monitor-pilot/20261116T150101461Z-56492e94.dump.cms
SHA-256 faa78f173b094a1278e172ebca671fd24e91735297cff7ae3018d3adb343156b
```

No se restauró sobre la base operativa. La integración utilizó PostgreSQL independiente; el checksum no se presenta como una nueva prueba de restauración del respaldo real.

## Windows

Cliente construido desde el frontend aprobado, excluyendo el borrador de configuración global de intervalos. Archivo: `artifacts/LaPlataITMonitor-observation-partial-r1.exe`.

SHA-256: `3d423655faa6ee826631efa62eff3f378f3e37a5fe904f4922eaf7cf7b2bcf46`.

Instalador privado preparado: `artifacts/LaPlataITMonitor-observation-partial-r1-setup.exe`. El acceso directo del escritorio apunta al cliente nuevo, que fue abierto. Se preservaron el cliente anterior y su acceso directo (`La Plata IT Monitor.previous.lnk`). No se cerraron forzosamente ventanas anteriores del usuario ni se eliminaron perfiles temporales bloqueados.

## Archivos funcionales

Backend: `backend/src/dashboard/service.js`, `backend/src/inventory/dvr-overview.js`, `backend/src/diagnostics/overview.js`.

Frontend: `frontend/js/observation-presentation.js`, `dashboard-app.js`, `dvr-inventory.js`, `diagnostics-app.js` y `frontend/css/dashboard.css`.

Pruebas: `backend/test/observation-coverage.test.js` y expectativa de etiqueta en `desktop/test/dashboard.test.js`. Procedencia: `backend/scripts/verify-observation-revision.cjs`, delegación en `verify-client-provenance.cjs`, `SOURCE-CHANGES.json` y snapshot `baseline/diagnostics-app.js`.

Los scripts de preparación, promoción, ensayo nativo y validación Tauri se conservan en esta carpeta. `INFORME.md` sigue siendo la auditoría previa; este documento registra la implementación posterior.

## Reversión

Si se autoriza por una regresión, dentro de Ubuntu:

```bash
sudo node -e 'require("/var/lib/la-plata-it-monitor-pilot/observation-coverage-validation/promote.cjs").rollback("ROLLBACK_OBSERVATION_COVERAGE").then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error("Reversion no completada; revisar el estado del monitor");process.exitCode=1})'
```

La reversión valida baseline, integridad y protecciones; repone los tres módulos anteriores y verifica salud con el mismo mecanismo. Conserva esquema, configuración e historia. No debe forzarse si hubo cambios posteriores de configuración o release. No se ejecutó rollback sobre producción para fabricar una prueba.

En Windows puede restituirse el acceso directo guardado, que apunta a `LaPlataITMonitor-clock-local-r1.exe`. El cliente previo interpreta los estados antiguos; por eso se recomienda revertir coordinadamente ambos componentes si fuese necesario.

Evidencias principales: `FINAL.json`, `backend-final.log`, `desktop-implementation-final.log`, `windows-live-final.log`, `WINDOWS-LIVE.json`, `SHORTCUT.json` y `windows-partial.png`. No contienen claves administrativas ni contraseñas. Los recibos y artefactos anteriores se preservaron.
