# Producción Windows r5 — Alertas por evidencia

## Resultado

Cliente actualizado de **6.5.42-visual-20261124-r4** a **6.5.42-visual-20261127-r5**, abierto desde el acceso directo habitual. Fecha de apertura final: **2026-11-27T13:05:22.5402086Z UTC** (Paraguay UTC−03:00).

| Elemento | Valor |
|---|---|
| Ejecutable | `C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-visual-20261127-r5.exe` |
| Acceso directo | `C:\Users\5200788\Desktop\La Plata IT Monitor.lnk` |
| SHA-256 r4 | `22cfcbb4835f0dbd235bfd2eaf4f582984c7b0eb95e317f0644a3e19ea65e8d3` |
| SHA-256 r5 | `619776f532b009a4359c467cd35e4337cd430ceb19f084e2033785f3c8dcf3fc` |
| Identidad | `com.laplata.itmonitor` |
| Versión interna Tauri conservada | 0.1.0; revisión de entrega 6.5.42-visual-20261127-r5 |
| Perfil y DPAPI | Conservados; hashes de autorización sin cambios |

## Comprobaciones

- **255 pruebas del cliente: 251 aprobadas, 0 fallidas, 4 omitidas.** Son las cuatro integraciones opcionales existentes que requieren PostgreSQL aislado y TEST_REPLACEMENT_E2E (cámaras de sucursal, inventario, entrega de inventario y reemplazo). No se ejecutaron contra producción.
- **6 pruebas nativas Rust aprobadas**, sin fallos. Permanece la advertencia anterior por LOCK no utilizado. Compilación release/custom-protocol con dependencias bloqueadas, offline y configuración real de producción; sin devUrl, perfil Dev ni cambios de seguridad nativos.
- Dos validaciones completas en **Tauri real**: candidato y apertura desde el acceso habitual, ambas con producción, preferencias y autorización existentes. **65 sucursales, 63 DVR**. HTTPS validado por los mecanismos normales, sin excepciones TLS.
- Autorización administrativa disponible; lector Dev rechazado fuera de contexto. Renovación de sesión corta probada mediante un 401 simulado exclusivamente en un GET local: el mecanismo nativo recuperó la sesión sin regenerar ni copiar DPAPI. Selección, filtros y diagnósticos guardados se conservaron.
- Panel, Sucursales, Directorio técnico, Inventario, Diagnósticos, Administración y Alertas revisados. Navegación al DVR 27, sucursal 6, canal 4, sin pulsar Verificar ahora.
- Actualización automática de 30 segundos, foco, filtros y posición conservados. Desconexión simulada exclusivamente en el cliente: últimos datos retenidos y marcados desactualizados; recuperación posterior satisfactoria.
- Cuatro categorías contrastadas con incidencias actuales de la API. **18 pérdidas de señal confirmadas, 11 pendientes y 29 incidencias de cámaras abiertas.** Las cifras son dinámicas. Los 29 identificadores coinciden con la auditoría original; no se eliminaron ni resolvieron incidencias desde el cliente. La sucursal 07 conserva 4 pendientes.
- Los estados por canal se compararon con las respuestas reales almacenadas, incluidas read_only=true y network_requests=0. Se comprobaron filtros de confirmadas/pendientes/sucursal, contador de mostradas frente al total y ausencia de pendientes en el grupo confirmado. Revisión a **1366, 960 y 480** sin desbordamiento de página.
- Historial separado: 50 registros resueltos consultados sin modificaciones. No se invocaron rutas de ejecución de diagnósticos ni búsquedas de grabaciones; las lecturas adicionales son GET de información ya almacenada, limitadas a dos en paralelo y reutilizadas mientras no cambie su comprobación.

Evidencia: [cliente](client-full.log), [Rust](rust-tests.log), [compilación](BUILD.json), [candidato](CANDIDATE-VALIDATION.json), [acceso directo](SHORTCUT-VALIDATION.json), [estado final](FINAL-STATE.json).

## Cambios y trazabilidad

La presentación aprobada deja de estar limitada a Dev: se comparte en producción y desarrollo sin cambiar la política de permisos de cada perfil. Título **Incidencias abiertas**, contadores filtrados y clasificación de evidencia reciente. Solo cinco archivos de compilación difieren de r4: frontend/index.html, frontend/css/visual-stage1.css, frontend/js/incidents-app.js y los dos módulos nuevos signal-evidence.js y signal-workspace.js. Las fuentes nativas y controles de producción permanecen iguales; [revisión](SOURCE-REVIEW.json) y [manifiesto compilado](SOURCE-MANIFEST.json).

Al habilitar la vista en producción, cuatro pruebas anteriores utilizaban contratos simulados que solo devolvían incidencias y otra esperaba la presentación previa de r4. Se actualizaron los contratos de los GET guardados y la expectativa de r5, conservando las aserciones de navegación, permisos e historial. La suite completa posterior está aprobada. No se omitieron fallos.

El primer ensayo del candidato detectó una pérdida de foco durante la espera de actualización: no se publicó, se cerró el candidato y se reabrió r4. Su causa no quedó demostrada. Se conservó la evidencia first-CANDIDATE-FAILURE.json y se repitió **el mismo ejecutable**, añadiendo solo trazabilidad al validador. El nuevo ensayo y el posterior desde el acceso directo aprobaron el foco sin cambiar fuentes ni omitir la aserción. Registros: candidate-focus.json y shortcut-focus.json.

## Respaldo y reversión

Respaldo verificado: `C:\Proyectos\la-plata-it-monitor\design\alerts-production-20261127\rollback\previous-production.exe` y `previous-production.lnk`. El ejecutable r4 original permanece intacto en su ubicación anterior. No se copiaron perfiles, secretos ni DPAPI.

Para revertir: cerrar normalmente r5; ejecutar `powershell.exe -NoProfile -File C:\Proyectos\la-plata-it-monitor\design\alerts-production-20261127\rollback.ps1`; abrir el acceso habitual. El script verifica los hashes y restablece el acceso hacia r4 conservado. Los validadores de publicación y apertura ejecutan reversión ante un fallo crítico. No hay migraciones ni cambios de dependencias.

## Capturas

[Alertas 1366](captures/shortcut-r5-1366.png) · [960](captures/shortcut-r5-960.png) · [480](captures/shortcut-r5-480.png) · [Sucursal 07 pendiente](captures/shortcut-branch07-pending.png).

**Ubuntu, PostgreSQL, DVR, intervalos, incidencias, reglas e históricos no fueron modificados.** No se usó SSH, no se ejecutaron diagnósticos manuales y no se realizó push. Se actualizó exclusivamente el cliente Windows y su acceso habitual; sin accesos duplicados.
