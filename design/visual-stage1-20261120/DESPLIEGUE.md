# Despliegue Windows — rediseño visual, etapa 1

20/11/2026. **Cliente actualizado y abierto desde el acceso directo. Ubuntu y PostgreSQL sin cambios.**

## Versión y estado final

| Elemento | Resultado |
|---|---|
| Compilación publicada | **6.5.42-visual-stage1-r1**, release optimizado de Windows. Versión base Tauri conservada: 0.1.0. |
| Ejecutable | `C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-visual-stage1-r1.exe` |
| SHA-256 | `bac751af380e9e7dbe7f9f38976c51f6c0eb4ab16633a7857dc899a5f1fffd03` |
| Acceso directo | `C:\Users\5200788\Desktop\La Plata IT Monitor.lnk`, actualizado y verificado. |
| Versión anterior | `LaPlataITMonitor-channel-metadata-r1.exe`, conservada en su ubicación original y copiada en `delivery/rollback/previous-client.exe`. |
| Estado | Pruebas nativas satisfactorias; aplicación abierta nuevamente mediante el acceso directo, en ejecución normal. |
| Backend | Continúa el existente; no se conectó por SSH ni se actualizó Ubuntu. |

Se compiló un ejecutable release independiente; no se instaló un MSI/NSIS ni se cambió el registro de Windows. El destino anterior del acceso directo se preservó antes de modificarlo. El candidato debug de la etapa anterior no se utilizó como cliente de producción.

## Procedimiento ejecutado

1. Se repitió la suite del cliente: **195 aprobadas, 0 fallidas, 4 omitidas** sobre 199 pruebas.
2. Se verificaron los archivos de la etapa local y se comparó su baseline con el frontend del cliente anterior. La única diferencia preexistente de empaquetado era el panel global experimental. Se mantuvo exactamente su exclusión, siguiendo el procedimiento de entrega anterior; no se incorporaron funciones pendientes ajenas al rediseño.
3. Se respaldaron acceso directo y ejecutable anterior, con sus hashes, en `delivery/rollback/`.
4. Se generó `delivery/frontend/`, con inventario de hashes en `delivery/SOURCES.json`; se compiló mediante Tauri en modo release usando `delivery/tauri.release.json`.
5. Se validó el ejecutable final en Tauri/WebView2 real, con perfiles temporales aislados, TLS verificado y la autorización DPAPI existente. La política nativa de desarrollo permaneció deshabilitada y no se incluyó el panel global experimental.
6. Superadas las pruebas, se cambió el acceso directo mediante un enlace provisional verificado y copia reversible.
7. Se abrió **el archivo .lnk**, no únicamente su ejecutable destino, y se comprobó el proceso, su ruta y SHA-256. En esa misma ventana se validaron Panel, Sucursales, Alertas y Dispositivos.
8. Se cerraron las ventanas de comprobación y se abrió el acceso directo en ejecución normal para el usuario. Evidencia: `FINAL-WINDOWS-STATE.json`.

## Validación nativa de la versión release

| Prueba | Evidencia |
|---|---|
| Datos guardados reales | 65 sucursales, 63 DVR, 64 equipos activos. Lectura vía API HTTPS del servidor, sin conexión directa a PostgreSQL. |
| Estados parciales | 19 sucursales en el filtro parcial durante la validación. Se consultó la vista guardada de sucursal 01: ocho canales; no se ejecutó ningún diagnóstico ni se alteró el piloto. |
| Resoluciones | Panel y Sucursales a 1366, 960 y 480 px; sin desbordamiento horizontal global. Tablas con desplazamiento interno. |
| Renovación | Un 401 simulado exclusivamente en la ventana de prueba provocó recuperación real de sesión mediante DPAPI. Filtro parcial, selección de sucursal y cámaras conservados. |
| Actualización periódica | Ciclo real de 30 segundos; filtro, selección y evidencia técnica abierta conservados. |
| Fallo temporal | Lectura de panel interrumpida en el cliente, resultados visibles como desactualizados; recuperación posterior correcta. |
| Orden y navegación | Orden por prioridad y filtro parcial conservados al navegar Panel → Sucursales en la ventana abierta desde el acceso directo. El orden sigue limitado explícitamente a la página consultada. |
| Seguridad | HTTPS con validación normal, `__LA_PLATA_DEV__ = false`, ningún token/clave exportado a informes y ninguna escritura de inventario o diagnóstico. La renovación utiliza el mecanismo nativo de autorización existente. |
| Errores JavaScript | Ninguno en las validaciones satisfactorias. |

La prueba del ejecutable se documenta en [DEPLOYMENT-NATIVE-RESULTS.json](DEPLOYMENT-NATIVE-RESULTS.json); la prueba desde el acceso directo, en [SHORTCUT-VALIDATION.json](SHORTCUT-VALIDATION.json).

### Contadores frente a la API

Se contrastaron los valores mostrados con las mismas respuestas autorizadas que recibió el cliente; no se comparó indiscriminadamente el conteo de observaciones con el conteo de incidencias.

| Indicador de incidencias | API | Windows |
|---|---:|---:|
| Activas | 23 | 23 |
| Sucursales afectadas | 12 | 12 |
| DVR con incidencia de conexión | 0 | 0 |
| Pérdidas de señal con incidencia | 23 | 23 |
| HDD | 0 | 0 |
| Grabaciones | 0 | 0 |

Las cuatro tarjetas también coincidieron: Fecha y horario 0; Cámaras sin señal 23; HDD y grabaciones 0; DVR fuera de línea 0. Los valores son una instantánea del servidor, no constantes del diseño. Que haya 23 incidencias de señal y 19 observaciones de cámaras sin señal en otra consulta responde a fuentes y momentos distintos; el cliente conserva los criterios existentes y no recalcula incidencias.

### Cuatro integraciones opcionales revisadas

Permanecieron omitidas por su activación optativa `TEST_REPLACEMENT_E2E=1`. Se revisó su aislamiento: requieren una base generada con nombre restringido, host `127.0.0.1`, datos ficticios y creación de esquemas/migraciones de pruebas.

- `branch-cameras-e2e.test.js`: navegador, API y cámaras con PostgreSQL aislado.
- `dvr-inventory-e2e.test.js`: listado y registro protegido con PostgreSQL aislado.
- `dvr-inventory-delivery-e2e.test.js`: variante que apunta al paquete de entrega de la etapa anterior; no se utilizó como evidencia del nuevo release.
- `replacement-e2e.test.js`: reemplazo integral con inventario e historial ficticios.

No se habilitaron esas escrituras ni se apuntaron a PostgreSQL del servidor. No se declaran aprobadas. Las pruebas obligatorias del nuevo cliente con datos guardados, sesión y navegación sí se realizaron en Tauri real, sin escrituras de negocio.

## Reversión comprobada

El primer intento de comprobación del acceso directo detectó un defecto del propio script: PowerShell devolvió un objeto JSON para un único proceso y el script esperaba un arreglo. El acceso directo se restauró automáticamente al anterior; no fue un fallo del backend o de la aplicación. Se normalizó la respuesta y se repitió todo el ensayo desde el acceso directo, que finalizó correctamente. `SHORTCUT-FAILURE.json` y `SHORTCUT-ROLLBACK.json` conservan esa evidencia histórica; **no representan el estado final**, registrado después en `SHORTCUT-VALIDATION.json` y `FINAL-WINDOWS-STATE.json`.

Para volver al cliente anterior, cerrar la ventana nueva y ejecutar en PowerShell:

```powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor'
powershell.exe -NoProfile -File design/visual-stage1-20261120/rollback-shortcut.ps1
Start-Process "$env:USERPROFILE\Desktop\La Plata IT Monitor.lnk"
```

El script comprueba los hashes del acceso directo respaldado y del ejecutable anterior, restaura únicamente el enlace y verifica su destino. No elimina el release nuevo, no cambia datos de usuario y no toca Ubuntu. No es necesario restaurar bases ni reiniciar el monitoreo.

## Capturas finales

- [Panel abierto desde el acceso directo](release-captures/panel-from-shortcut.png).
- [Sucursales y cámaras desde el acceso directo](release-captures/branches-from-shortcut.png).
- [Panel 1366](release-captures/panel-1366.png), [960](release-captures/panel-960.png), [480](release-captures/panel-480.png).
- [Sucursales 1366](release-captures/sucursales-1366.png), [960](release-captures/sucursales-960.png), [480](release-captures/sucursales-480.png).

No hubo cambios en Ubuntu, PostgreSQL, DVR, intervalos, diagnósticos, reglas de incidencias ni el piloto experimental. No se realizó push. Se conservaron los perfiles temporales de validación sin forzar borrados; las ventanas de comprobación se cerraron.
