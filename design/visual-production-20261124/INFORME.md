# Despliegue Windows del rediseño visual — 24/11/2026

## Resultado instalado

Se actualizó el acceso directo existente **La Plata IT Monitor**, sin crear otro en el escritorio. El cliente se abrió desde ese acceso con el perfil productivo habitual y quedó abierto. No hubo despliegue de backend ni migraciones.

| Elemento | Resultado |
|---|---|
| Compilación instalada | `6.5.42-visual-20261124-r3` |
| Versión interna Tauri conservada | `0.1.0` |
| Identidad productiva | `com.laplata.itmonitor` |
| Ejecutable | `C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-visual-20261124-r3.exe` |
| Tamaño | 9.008.128 bytes |
| SHA-256 | `31fd718012421c64828daaeb910b381ff363b96c2453dbe683e23fe3e6820ccc` |
| Acceso actualizado | `C:\Users\5200788\Desktop\La Plata IT Monitor.lnk` |
| Backend consultado | `https://10.0.111.140:9443` |
| Apertura normal final | 24/11/2026 16:08:55, Paraguay; ventana «La Plata IT Monitor» |

La apertura final utiliza la configuración existente, sin carpeta WebView alternativa ni argumentos de depuración. Evidencia: [estado final](FINAL-STATE.json), [compilación](BUILD.json), [publicación](SHORTCUT-UPDATED.json).

## Alcance visual y funcionamiento

Se incorporaron Panel compacto, Sucursales, Directorio técnico independiente, Inventario DVR compacto, Diagnósticos y Administración reorganizados. Alertas conserva sus cuatro categorías y el contador del servidor.

La validación del ejecutable y la repetición desde el acceso directo utilizaron Tauri real y consultas HTTPS sobre datos guardados. Se comprobaron:

- **63 DVR registrados y 65 sucursales**, coincidentes con las respuestas API.
- Inventario con seis columnas, paginación y «Ver DVR» abriendo el equipo correcto; se conservó la página al regresar.
- Diagnósticos con resultados almacenados, selector y acciones disponibles según la autorización productiva. No se pulsó «Verificar ahora».
- Administración general y del DVR disponibles, incluyendo edición; no se ejecutaron operaciones administrativas sobre dispositivos.
- Directorio con las 65 sucursales; filtros y orden de Sucursales conservados tras renovar la sesión.
- Renovación real de la sesión corta mediante el mecanismo nativo existente, tras simular localmente una respuesta 401 a una consulta GET. La autorización persistente siguió vigente; selección y resultados guardados permanecieron visibles.
- Cuatro categorías de Alertas y **32 incidencias activas durante la captura**, coincidentes con el resumen del servidor. Este contador puede variar por el monitoreo normal.
- Preferencia del backend y hashes de ambos archivos DPAPI sin cambios. No se copiaron, eliminaron ni trasladaron archivos DPAPI.
- Perfil productivo distinto de Dev; comandos del lector Dev rechazados en producción con `INVALID_CONTEXT`. Dev continúa bloqueando la restauración administrativa antes de IPC.
- Ninguna solicitud de diagnóstico o búsqueda de grabaciones iniciada por la navegación. La instrumentación admitió GET/OPTIONS y no observó escrituras de negocio. Las renovaciones de sesión nativas son las ya existentes.

Evidencia reproducible: [validación del candidato](CANDIDATE-VALIDATION.json), [validación desde el acceso directo](SHORTCUT-VALIDATION.json), [validador](validate-release.cjs).

## Pruebas

| Validación | Resultado |
|---|---|
| Suite completa del cliente | **237 aprobadas, 0 fallidas, 4 omitidas**; 241 casos |
| Suite nativa Rust | **6 aprobadas, 0 fallidas** |
| Compilación release/custom-protocol | Aprobada; dependencias bloqueadas, modo offline |
| Tauri productivo, candidato r3 | Aprobado |
| Tauri abierto desde el acceso actualizado | Aprobado |
| Apertura final normal desde el mismo acceso | Aprobada; aplicación abierta |

Las cuatro integraciones opcionales omitidas requieren habilitar `TEST_REPLACEMENT_E2E` y PostgreSQL aislado: cámaras de sucursal, dos variantes de entrega/inventario y reemplazo integral. **No se cuentan como aprobadas.** No se usó PostgreSQL productivo para ejecutarlas. La lectura real de las siete vistas se comprobó por separado en Tauri. Rust conserva una advertencia previa por un `LOCK` no utilizado.

Registros: [cliente](client-full.log), [Rust](rust-tests.log), [compilación](build.log). Los manifiestos verifican las fuentes antes y después de compilar: [manifiesto final](SOURCE-MANIFEST.json).

## Correcciones necesarias descubiertas durante la entrega

1. **Continuidad al renovar autorización:** Diagnósticos y Grabaciones podían perder datos al cambiar la sesión corta. Ahora conservan resultados del mismo equipo durante una renovación recuperable y los retiran ante rechazo definitivo o cambio de destino. Las acciones siguen deshabilitadas mientras falta autorización. Se añadieron regresiones.
2. **Conservación DPAPI:** la restauración nativa eliminaba el archivo de autorización ante rechazo. Ahora devuelve el error y mantiene bloqueado el acceso, conservando el archivo. La revocación explícita permanece disponible. No se amplían permisos.
3. **Primera carga de Inventario en producción:** una carga interrumpida durante la inicialización podía quedar sin reanudarse; el código de recuperación anterior solo cubría Dev. Se añadió `ensureLoaded`, que recupera exclusivamente la primera lectura pendiente cuando la vista está visible y autorizada, sin duplicarla si está en curso o ya existe. La prueba nueva verifica esa condición.

Fuentes ajustadas: `frontend/js/inventory-app.js`, `frontend/js/diagnostics-app.js`, `frontend/js/recordings-app.js`, `frontend/js/dvr-inventory.js` y `desktop/src-tauri/src/admin_auth.rs`. Pruebas: `desktop/test/production-deployment.test.js`, `desktop/test/dvr-inventory.test.js`. Las diferencias frontend están vinculadas a los hashes aprobados mediante [revisión de continuidad](SESSION-CONTINUITY-REVIEW.json).

Los candidatos r1/r2 no quedaron instalados. Los primeros ensayos desde el acceso directo detectaron la primera carga incompleta y restauraron automáticamente el acceso original; se conservaron sus registros de fallo para trazabilidad. El r3 superó tanto el ensayo del candidato como el ensayo desde el acceso directo. Los archivos `*-FAILURE.json` y `ROLLED-BACK.json` corresponden a esos intentos anteriores; el estado vigente consta en `SHORTCUT-VALIDATION.json` y `FINAL-STATE.json`.

## Capturas del ejecutable final

- [Panel general](captures/shortcut-panel.png).
- [Sucursales](captures/shortcut-branches.png).
- [Directorio técnico](captures/shortcut-directory.png).
- [Inventario DVR](captures/shortcut-inventory.png).
- [Diagnósticos](captures/shortcut-diagnostics.png).
- [Administración](captures/shortcut-administration.png).
- [Alertas](captures/shortcut-alerts.png).

## Respaldo y reversión

El ejecutable anterior permanece en su ubicación original y también en `rollback/previous-production.exe`, con SHA-256 `bac751af380e9e7dbe7f9f38976c51f6c0eb4ab16633a7857dc899a5f1fffd03`. El acceso original se conserva en `rollback/previous-production.lnk`, con SHA-256 `2e8b08e86f446e799ca123136e260b21b13be0429047db200abaac97078f75cf`. No se respaldaron credenciales DPAPI.

Para revertir, cerrar normalmente el cliente actual, ejecutar lo siguiente y abrir el acceso habitual:

```powershell
Set-Location C:\Proyectos\la-plata-it-monitor
& .\design\visual-production-20261124\rollback.ps1
Start-Process -FilePath 'C:\Users\5200788\Desktop\La Plata IT Monitor.lnk'
```

El script verifica los hashes y restaura los bytes originales del acceso. No cambia el perfil, las autorizaciones ni preferencias. El publicador y el validador revierten ante un fallo crítico después de cambiar el acceso. Se probó esa reversión durante los intentos fallidos anteriores.

## Límites de esta entrega

No se modificaron Ubuntu, PostgreSQL, DVR, intervalos, reglas ni datos históricos. No se ejecutaron diagnósticos manuales ni búsquedas de grabaciones, ni se realizó push. La comprobación de historial y resultados es de lectura; no se afirma haber comparado toda la base fila por fila mientras el monitoreo existente seguía funcionando. Los permisos administrativos se verificaron sin realizar escrituras de prueba sobre producción.
